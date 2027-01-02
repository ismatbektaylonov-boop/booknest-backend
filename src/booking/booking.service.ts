import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import { publicPropertyBrand } from '../hotel/hotel.queries.js';
import { HotelSchema } from '../hotel/hotel.schema.js';
import { demoInventoryFilter } from '../room/demo-inventory.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientSession, Types } from 'mongoose';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import {
  buildOfferCriteria,
  estimatedStayPrice,
  requireLocalCheckIn,
} from '../availability/availability.criteria.js';
import {
  capacityFilter,
  excludeOccupiedRooms,
} from '../availability/availability.queries.js';
import { CategorySchema } from '../category/category.schema.js';
import { CitySchema } from '../city/city.schema.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { duplicateKey, objectId } from '../common/catalog/catalog.js';
import type { Environment } from '../config/environment.js';
import { CountrySchema } from '../country/country.schema.js';
import { DatabaseService } from '../database/database.service.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import type { HotelRecord } from '../hotel/hotel.schema.js';
import { type Translations } from '../i18n/translated-text.js';
import { InventoryAccessService } from '../inventory/inventory-access.service.js';
import { MemberSchema, MemberStatus } from '../member/member.schema.js';
import { currencyMinorUnits } from '../room-type/room-currencies.js';
import { RoomTypeStatus } from '../room-type/room-type.enums.js';
import { RoomTypeSchema } from '../room-type/room-type.schema.js';
import { RoomStatus } from '../room/room.enums.js';
import { RoomSchema } from '../room/room.schema.js';
import type {
  BookingLookupInput,
  CreateBookingHoldInput,
} from './booking.dto.js';
import {
  BookingAction,
  BookingException,
  bookingFingerprint,
  bookingLookup,
  bookingReference,
  bookingTransition,
  stayDates,
} from './booking.rules.js';
import { BookingStatus, type BookingRecord } from './booking.schema.js';
import { BookingStore } from './booking.store.js';
import { bookingTransaction } from './booking.transaction.js';

export type BookingScope = 'customer' | 'admin' | 'manager';
const MAX_ACTIVE_HOLDS = 3;
const CREATES_PER_MINUTE = 10;

function nameSnapshot(name: string, translations?: Translations | null) {
  return {
    name,
    translations: Object.fromEntries(
      Object.entries(translations ?? {}).map(([locale, text]) => [
        locale,
        { name: text.name },
      ]),
    ),
  };
}

@Injectable()
export class BookingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly store: BookingStore,
    private readonly access: InventoryAccessService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async createHold(
    input: CreateBookingHoldInput,
    actor: AuthenticatedSession,
  ): Promise<BookingRecord> {
    const idempotency = {
      memberId: objectId(actor.member._id),
      idempotencyKey: input.idempotencyKey,
    };
    const { guest, fingerprint } = bookingFingerprint(input);
    const [bookings, occupancy, members, types, rooms] = await Promise.all([
      this.store.bookings(),
      this.store.occupancy(),
      this.database.getModel('Member', MemberSchema),
      this.database.getModel('RoomType', RoomTypeSchema),
      this.database.getModel('Room', RoomSchema),
    ]);

    const replay = (existing: BookingRecord) => {
      if (existing.requestFingerprint !== fingerprint) {
        throw new BookingException(
          'BOOKING_IDEMPOTENCY_CONFLICT',
          'This request key was already used with different details',
        );
      }
      return existing;
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await bookingTransaction(bookings.db, async (session) => {
          // Serializes quotas across processes, including requests for different hotels.
          const member = await members.updateOne(
            { _id: idempotency.memberId, memberStatus: MemberStatus.ACTIVE },
            { $inc: { bookingRevision: 1 } },
            { session, timestamps: false },
          );
          if (!member.matchedCount)
            throw new NotFoundException('Active member not found');
          const existing = await bookings
            .findOne(idempotency)
            .session(session)
            .lean<BookingRecord>();
          if (existing) return replay(existing);

          const now = new Date();
          if (
            (await bookings
              .countDocuments({
                memberId: idempotency.memberId,
                createdAt: { $gte: new Date(now.getTime() - 60_000) },
              })
              .session(session)) >= CREATES_PER_MINUTE
          ) {
            throw new BookingException(
              'BOOKING_RATE_LIMIT',
              'Too many booking holds in the last minute',
              429,
            );
          }
          if (
            (await bookings
              .countDocuments({
                memberId: idempotency.memberId,
                bookingStatus: BookingStatus.HELD,
                holdExpiresAt: { $gt: now },
              })
              .session(session)) >= MAX_ACTIVE_HOLDS
          ) {
            throw new BookingException(
              'BOOKING_HOLD_LIMIT',
              'Cancel an active hold or wait for it to expire',
            );
          }
          const criteria = buildOfferCriteria(
            input,
            true,
            this.config.get('MAX_STAY_NIGHTS', { infer: true }),
            now,
          );
          const stay = criteria.stay!;
          const hotelId = objectId(input.hotelId);
          const roomTypeId = objectId(input.roomTypeId);
          const hotel = await this.access.lockHotel(hotelId, session, {
            hotelStatus: HotelStatus.ACTIVE,
          });
          if (
            hotel.brandId ||
            (hotel.propertyClassification &&
              hotel.propertyClassification !==
                PropertyClassification.EXTERNAL_CATALOG)
          ) {
            const hotels = await this.database.getModel('Hotel', HotelSchema);
            const [visible] = await hotels
              .aggregate([
                { $match: { _id: hotelId } },
                ...publicPropertyBrand(),
                { $project: { _id: 1 } },
              ])
              .session(session);
            if (!visible) throw new NotFoundException('Hotel not found');
          }
          const hotelTimezone = await this.lockDestination(hotel, session);
          requireLocalCheckIn(stay, now, hotelTimezone);

          const type = await types
            .findOne({
              _id: roomTypeId,
              hotelId,
              roomStatus: RoomTypeStatus.ACTIVE,
              ...(hotel.propertyClassification ===
                PropertyClassification.BRAND_DEMO && { isDemo: true }),
            })
            .session(session)
            .lean();
          if (!type) throw new NotFoundException('Room type not found');
          const capacity = capacityFilter(criteria);
          if (
            type.roomMaxAdults < capacity.roomMaxAdults.$gte ||
            type.roomMaxChildren < capacity.roomMaxChildren.$gte ||
            type.roomMaxGuests < capacity.roomMaxGuests.$gte
          ) {
            throw new BookingException(
              'BOOKING_CAPACITY',
              'The room type cannot accommodate the requested guests',
            );
          }
          const currency = type.roomCurrency;
          const nightlyPrice = type.roomBasePrice;
          if (
            (input.expectedCurrency === undefined) !==
            (input.expectedNightlyPrice === undefined)
          )
            throw new BadRequestException(
              'Provide both the expected nightly price and currency',
            );
          if (
            input.expectedCurrency !== undefined &&
            (input.expectedCurrency !== currency ||
              input.expectedNightlyPrice !== nightlyPrice)
          ) {
            throw new BookingException(
              'BOOKING_PRICE_CHANGED',
              'Refresh the offer and accept the current price',
            );
          }
          if (currencyMinorUnits(currency) === undefined)
            throw new BookingException(
              'BOOKING_PRICE_UNAVAILABLE',
              'Room pricing is unavailable',
            );
          const totalPrice = estimatedStayPrice(
            nightlyPrice,
            criteria.rooms,
            stay.nights,
          );
          const selected = await rooms
            .aggregate<{ _id: Types.ObjectId }>([
              {
                $match: {
                  hotelId,
                  roomTypeId,
                  roomStatus: RoomStatus.ACTIVE,
                  ...demoInventoryFilter(type.isDemo),
                },
              },
              ...excludeOccupiedRooms(stay, now),
              { $sort: { _id: 1 } },
              { $limit: criteria.rooms },
              { $project: { _id: 1 } },
            ])
            .session(session);
          if (selected.length !== criteria.rooms)
            throw new BookingException(
              'BOOKING_UNAVAILABLE',
              'The requested rooms are no longer available',
            );

          const allocatedRoomIds = selected.map(({ _id }) => _id);
          const obsolete = await occupancy
            .aggregate<{ _id: Types.ObjectId }>([
              {
                $match: {
                  roomId: { $in: allocatedRoomIds },
                  stayDate: { $gte: stay.checkIn, $lt: stay.checkOut },
                  bookingId: { $exists: true },
                  holdExpiresAt: { $lte: now },
                },
              },
              { $group: { _id: '$bookingId' } },
            ])
            .session(session);
          await this.store.reclaim(
            obsolete.map(({ _id }) => _id),
            now,
            session,
            bookings,
          );

          const capturedAt = new Date();
          const holdExpiresAt = new Date(
            capturedAt.getTime() +
              this.config.get('BOOKING_HOLD_MINUTES', { infer: true }) * 60_000,
          );
          const [booking] = await bookings.create(
            [
              {
                ...idempotency,
                requestFingerprint: fingerprint,
                bookingReference: bookingReference(),
                hotelId,
                cityId: hotel.cityId,
                roomTypeId,
                allocatedRoomIds,
                checkIn: stay.checkIn,
                checkOut: stay.checkOut,
                hotelTimezone,
                adults: criteria.adults,
                children: criteria.children,
                guestInformation: guest,
                bookingStatus: BookingStatus.HELD,
                holdExpiresAt,
                priceSnapshot: {
                  currency,
                  nightlyPrice,
                  totalPrice,
                  numberOfNights: stay.nights,
                  numberOfRooms: criteria.rooms,
                  capturedAt,
                },
                hotelSnapshot: nameSnapshot(
                  hotel.hotelName,
                  hotel.translations,
                ),
                roomTypeSnapshot: nameSnapshot(
                  type.roomTypeName,
                  type.translations,
                ),
              },
            ],
            { session },
          );
          const nights = stayDates(stay);
          await occupancy.insertMany(
            allocatedRoomIds.flatMap((roomId) =>
              nights.map((stayDate) => ({
                roomId,
                stayDate,
                bookingId: booking._id,
                holdExpiresAt,
              })),
            ),
            { session, ordered: true },
          );
          return booking.toObject();
        });
      } catch (error) {
        if (!duplicateKey(error)) throw error;
        const existing = await bookings
          .findOne(idempotency)
          .lean<BookingRecord>();
        if (existing) return replay(existing);
      }
    }
    throw new BookingException(
      'BOOKING_UNAVAILABLE',
      'The requested rooms are no longer available',
    );
  }

  private async lockDestination(hotel: HotelRecord, session: ClientSession) {
    const [countries, cities, categories] = await Promise.all([
      this.database.getModel('Country', CountrySchema),
      this.database.getModel('City', CitySchema),
      this.database.getModel('Category', CategorySchema),
    ]);
    // Real writes give catalog status/timezone changes a write conflict with creation.
    const guard = { $inc: { __v: 1 } };
    const options = { session, timestamps: false };
    const country = await countries.updateOne(
      { _id: hotel.countryId, countryStatus: CatalogStatus.ACTIVE },
      guard,
      options,
    );
    const city = await cities
      .findOneAndUpdate(
        {
          _id: hotel.cityId,
          countryId: hotel.countryId,
          cityStatus: CatalogStatus.ACTIVE,
        },
        guard,
        options,
      )
      .lean();
    const category = await categories.updateOne(
      { _id: hotel.categoryId, categoryStatus: CatalogStatus.ACTIVE },
      guard,
      options,
    );
    if (!country.matchedCount || !city || !category.matchedCount)
      throw new NotFoundException('Hotel not found');
    return new Intl.DateTimeFormat('en', {
      timeZone: city.cityTimezone,
    }).resolvedOptions().timeZone;
  }

  async transition(
    input: BookingLookupInput,
    actor: AuthenticatedSession,
    scope: BookingScope,
    action: BookingAction,
    reason?: string,
  ): Promise<BookingRecord> {
    if (scope === 'admin') this.access.requireAdmin(actor);
    const [bookings, occupancy] = await Promise.all([
      this.store.bookings(),
      this.store.occupancy(),
    ]);
    const booking = await bookingTransaction(bookings.db, async (session) => {
      const current = await bookings
        .findOne({
          ...bookingLookup(input),
          ...(scope === 'customer' && { memberId: objectId(actor.member._id) }),
        })
        .session(session)
        .lean<BookingRecord>();
      if (!current) throw new NotFoundException('Booking not found');
      if (scope === 'manager') {
        await this.access.lockHotel(current.hotelId, session, {
          managerId: this.access.managerScope(actor),
        });
      }
      const now = new Date();
      const next = bookingTransition(current, action, now);
      if (next === current.bookingStatus) return current;
      if (next === BookingStatus.EXPIRED)
        return (
          (await this.store.expire(current._id, now, session, bookings)) ??
          current
        );

      const confirmed = next === BookingStatus.CONFIRMED;
      const statusFields = confirmed
        ? { confirmedAt: now }
        : next === BookingStatus.CANCELLED
          ? { cancelledAt: now, cancellationReason: reason }
          : { completedAt: now };
      const patch = await bookings
        .findOneAndUpdate(
          {
            _id: current._id,
            bookingStatus: current.bookingStatus,
            ...(current.bookingStatus === BookingStatus.HELD && {
              $expr: { $gt: ['$holdExpiresAt', '$$NOW'] },
            }),
          },
          { $set: { bookingStatus: next, ...statusFields } },
          { session, returnDocument: 'after' },
        )
        .lean<BookingRecord>();
      if (!patch) {
        const expired = await this.store.expire(
          current._id,
          new Date(),
          session,
          bookings,
        );
        if (expired) return expired;
        throw new BookingException(
          'BOOKING_RETRY',
          'Retry this booking operation',
          503,
        );
      }
      if (confirmed) {
        const retained = await occupancy.updateMany(
          { bookingId: current._id },
          { $unset: { holdExpiresAt: 1 } },
          { session },
        );
        if (
          retained.matchedCount !==
          current.priceSnapshot.numberOfRooms *
            current.priceSnapshot.numberOfNights
        ) {
          throw new BookingException(
            'BOOKING_UNAVAILABLE',
            'The booking no longer has its full inventory allocation',
          );
        }
      } else {
        await occupancy.deleteMany({ bookingId: current._id }, { session });
      }
      return patch;
    });
    if (booking.bookingStatus === BookingStatus.EXPIRED)
      throw new BookingException(
        'BOOKING_HOLD_EXPIRED',
        'The booking hold expired',
      );
    return booking;
  }

  async cleanupExpired(limit = 100) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 500)
      throw new BadRequestException('Cleanup limit must be between 1 and 500');
    const [bookings] = await Promise.all([
      this.store.bookings(),
      this.store.occupancy(),
    ]);
    const now = new Date();
    const rows = await bookings
      .find({
        bookingStatus: BookingStatus.HELD,
        holdExpiresAt: { $lte: now },
      })
      .sort({ holdExpiresAt: 1, _id: 1 })
      .limit(limit)
      .select('_id')
      .lean();
    let expired = 0;
    for (const { _id } of rows) {
      const changed = await bookingTransaction(bookings.db, (session) =>
        this.store.expire(_id, now, session, bookings),
      );
      if (changed) expired++;
    }
    return expired;
  }
}
