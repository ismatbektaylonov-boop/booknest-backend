import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PipelineStage, QueryFilter } from 'mongoose';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { isCalendarDate } from '../availability/availability.criteria.js';
import { objectId } from '../common/catalog/catalog.js';
import type { Locale } from '../i18n/locale.js';
import { localizedFields } from '../i18n/translated-text.js';
import { InventoryAccessService } from '../inventory/inventory-access.service.js';
import { currencyMinorUnits } from '../room-type/room-currencies.js';
import {
  BookingPeriod,
  BookingSort,
  type BookingListInput,
  type BookingLookupInput,
  type ManagedBookingListInput,
} from './booking.dto.js';
import type { Booking, BookingPage } from './booking.model.js';
import { bookingLookup, effectiveBookingStatus } from './booking.rules.js';
import { BookingStatus, type BookingRecord } from './booking.schema.js';
import type { BookingScope } from './booking.service.js';
import { BookingStore } from './booking.store.js';

const sorts: Record<BookingSort, Record<string, 1 | -1>> = {
  [BookingSort.NEWEST]: { createdAt: -1, _id: -1 },
  [BookingSort.OLDEST]: { createdAt: 1, _id: 1 },
  [BookingSort.CHECK_IN_ASC]: { checkIn: 1, _id: 1 },
  [BookingSort.CHECK_IN_DESC]: { checkIn: -1, _id: -1 },
};

function managedFilter(
  input?: ManagedBookingListInput,
): QueryFilter<BookingRecord> {
  if (!input) return {};
  const {
    hotelId,
    memberId,
    bookingReference,
    currency,
    checkIn,
    checkOut,
    createdDate,
  } = input;
  for (const date of [checkIn, checkOut, createdDate]) {
    if (date !== undefined && !isCalendarDate(date))
      throw new BadRequestException('Enter valid calendar dates');
  }
  if (currency && currencyMinorUnits(currency) === undefined)
    throw new BadRequestException('Unsupported currency');
  const created = createdDate
    ? new Date(createdDate + 'T00:00:00.000Z')
    : undefined;
  return {
    ...(hotelId && { hotelId: objectId(hotelId) }),
    ...(memberId && { memberId: objectId(memberId) }),
    ...(bookingReference && { bookingReference }),
    ...(currency && { 'priceSnapshot.currency': currency }),
    ...(checkIn && { checkIn }),
    ...(checkOut && { checkOut }),
    ...(created && {
      createdAt: {
        $gte: created,
        $lt: new Date(created.getTime() + 86_400_000),
      },
    }),
  };
}

function statusFilter(
  status: BookingStatus | undefined,
  now: Date,
): QueryFilter<BookingRecord> {
  if (status === BookingStatus.EXPIRED)
    return {
      $or: [
        { bookingStatus: BookingStatus.EXPIRED },
        { bookingStatus: BookingStatus.HELD, holdExpiresAt: { $lte: now } },
      ],
    };
  if (status === BookingStatus.HELD)
    return { bookingStatus: status, holdExpiresAt: { $gt: now } };
  return status ? { bookingStatus: status } : {};
}

export function bookingView(
  record: BookingRecord,
  locale: Locale,
  now = new Date(),
): Booking {
  const status = effectiveBookingStatus(record, now);
  return {
    _id: record._id.toHexString(),
    hotelId: record.hotelId.toHexString(),
    roomTypeId: record.roomTypeId.toHexString(),
    memberId: record.memberId.toHexString(),
    hotelName: localizedFields(record.hotelSnapshot, locale, { name: 'name' })
      .name,
    roomTypeName: localizedFields(record.roomTypeSnapshot, locale, {
      name: 'name',
    }).name,
    bookingReference: record.bookingReference,
    isDemo: true,
    hotelTimezone: record.hotelTimezone,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    adults: record.adults,
    children: record.children,
    guestInformation: record.guestInformation,
    priceSnapshot: {
      ...record.priceSnapshot,
      currencyMinorUnits: currencyMinorUnits(record.priceSnapshot.currency)!,
    },
    bookingStatus: status,
    paymentStatus: record.paymentStatus,
    holdExpiresAt: record.holdExpiresAt,
    confirmedAt: record.confirmedAt,
    cancelledAt: record.cancelledAt,
    cancellationReason: record.cancellationReason,
    expiredAt:
      record.expiredAt ??
      (status === BookingStatus.EXPIRED ? record.holdExpiresAt : null),
    completedAt: record.completedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class BookingReads {
  constructor(
    private readonly store: BookingStore,
    private readonly access: InventoryAccessService,
  ) {}

  private scope(
    actor: AuthenticatedSession,
    scope: BookingScope,
  ): PipelineStage.FacetPipelineStage[] {
    if (scope === 'customer')
      return [{ $match: { memberId: objectId(actor.member._id) } }];
    if (scope === 'admin') {
      this.access.requireAdmin(actor);
      return [];
    }
    this.access.managerScope(actor);
    return this.access.ownedHotels(actor);
  }

  async one(
    input: BookingLookupInput,
    actor: AuthenticatedSession,
    scope: BookingScope,
    locale: Locale,
  ) {
    const bookings = await this.store.bookings();
    const [booking] = await bookings.aggregate<BookingRecord>([
      { $match: bookingLookup(input) },
      ...this.scope(actor, scope),
      { $limit: 1 },
    ]);
    if (!booking) throw new NotFoundException('Booking not found');
    return bookingView(booking, locale);
  }

  async list(
    input: BookingListInput,
    actor: AuthenticatedSession,
    scope: BookingScope,
    locale: Locale,
    filters?: ManagedBookingListInput,
  ): Promise<BookingPage> {
    const now = new Date();
    const { page, pageSize, period, status, sort } = input;
    const bookings = await this.store.bookings();
    const today = {
      $dateToString: {
        date: now,
        timezone: '$hotelTimezone',
        format: '%Y-%m-%d',
      },
    };
    const [result] = await bookings
      .aggregate<{ items: BookingRecord[]; counts: { total: number }[] }>([
        { $match: { ...managedFilter(filters), ...statusFilter(status, now) } },
        ...this.scope(actor, scope),
        ...(period
          ? [
              {
                $match: {
                  $expr: {
                    [period === BookingPeriod.UPCOMING ? '$gt' : '$lte']: [
                      '$checkOut',
                      today,
                    ],
                  },
                },
              },
            ]
          : []),
        { $sort: sorts[sort] },
        {
          $facet: {
            items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
            counts: [{ $count: 'total' }],
          },
        },
      ])
      .allowDiskUse(true)
      .option({ maxTimeMS: 10_000 });
    return {
      page,
      pageSize,
      total: result?.counts[0]?.total ?? 0,
      items: result?.items.map((item) => bookingView(item, locale, now)) ?? [],
    };
  }
}
