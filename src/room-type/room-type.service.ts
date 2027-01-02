import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import { demoInventoryFilter } from '../room/demo-inventory.js';
import { LocalMediaStorage } from '../media/local-media.storage.js';
import { protectReservedInventory } from '../inventory/reservation-protection.js';
import type { Locale } from '../i18n/locale.js';
import {
  CATALOG_TEXT,
  translationsForInsert,
  translationUpdate,
} from '../i18n/translated-text.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ClientSession,
  PipelineStage,
  QueryFilter,
  Types,
} from 'mongoose';
import { AmenitySchema } from '../amenity/amenity.schema.js';
import type { AuthenticatedSession } from '../auth/auth.service.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  makeSlug,
  objectId,
  rejectDuplicate,
  validatedSlug,
} from '../common/catalog/catalog.js';
import { CountrySchema } from '../country/country.schema.js';
import { DatabaseService } from '../database/database.service.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import { publicDestinations } from '../hotel/hotel.queries.js';
import { HotelSchema } from '../hotel/hotel.schema.js';
import { validGallery } from '../hotel/hotel.validation.js';
import { InventoryAccessService } from '../inventory/inventory-access.service.js';
import { RoomStatus } from '../room/room.enums.js';
import { RoomSchema } from '../room/room.schema.js';
import { currencyMinorUnits } from './room-currencies.js';
import type {
  CreateRoomTypeInput,
  ManagedRoomTypeListInput,
  RoomTypeListInput,
  UpdateRoomTypeInput,
} from './room-type.dto.js';
import { RoomTypeStatus } from './room-type.enums.js';
import {
  groupInventory,
  inventoryStage,
  localizedRoomType,
  publicRoomAmenities,
  publicRoomTypeRelations,
  roomTypeFilters,
  roomTypeSort,
  toRoomType,
  type InventoryCounts,
  type RoomTypeView,
} from './room-type.queries.js';
import { RoomTypeSchema, type RoomTypeRecord } from './room-type.schema.js';
import {
  hasPublishableGallery,
  validCapacity,
  validMinorAmount,
} from './room-type.validation.js';

const editable = [
  'roomTypeName',
  'roomDescription',
  'roomSize',
  'roomMaxAdults',
  'roomMaxChildren',
  'roomMaxGuests',
  'roomBeds',
  'roomBasePrice',
  'roomCurrency',
  'roomImages',
  'roomAmenities',
] as const;

function validateDetails(
  record: Pick<
    RoomTypeRecord,
    | 'roomMaxAdults'
    | 'roomMaxChildren'
    | 'roomMaxGuests'
    | 'roomBasePrice'
    | 'roomCurrency'
  > & { roomImages: readonly { url: string; isCover: boolean }[] },
) {
  if (!validCapacity(record))
    throw new BadRequestException(
      'Room capacity must allow at least one adult and consistent guest limits',
    );
  if (!validGallery(record.roomImages))
    throw new BadRequestException(
      'Images must have unique URLs and at most one cover',
    );
  if (
    !validMinorAmount(record.roomBasePrice) ||
    currencyMinorUnits(record.roomCurrency) === undefined
  ) {
    throw new BadRequestException(
      'A supported currency and positive safe integer price are required',
    );
  }
}

function assertPublishable(
  room: Pick<RoomTypeRecord, 'roomDescription' | 'roomImages'>,
) {
  if (!room.roomDescription || !hasPublishableGallery(room.roomImages)) {
    throw new BadRequestException(
      'Publication requires a description and exactly one HTTPS or local cover image',
    );
  }
}

@Injectable()
export class RoomTypeService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: InventoryAccessService,
    private readonly media: LocalMediaStorage,
  ) {}

  private model() {
    return this.database.getModel('RoomType', RoomTypeSchema);
  }

  private amenities() {
    return this.database.getModel('Amenity', AmenitySchema);
  }

  private rooms() {
    return this.database.getModel('Room', RoomSchema);
  }

  private hotels() {
    return this.database.getModel('Hotel', HotelSchema);
  }

  private async validateAmenities(
    model: Awaited<ReturnType<RoomTypeService['amenities']>>,
    ids: Types.ObjectId[],
    active: boolean,
    session: ClientSession,
  ) {
    if (new Set(ids.map((id) => id.toHexString())).size !== ids.length)
      throw new BadRequestException('Room amenities must be unique');
    if (!ids.length) return;
    const count = await model
      .countDocuments({
        _id: { $in: ids },
        ...(active && { amenityStatus: CatalogStatus.ACTIVE }),
      })
      .session(session);
    if (count !== ids.length)
      throw new BadRequestException(
        'One or more amenities are missing or unavailable',
      );
  }

  private async hotelForRoomType(id: Types.ObjectId) {
    const model = await this.model();
    const found = await model.findById(id).select('hotelId').lean();
    if (!found) throw new NotFoundException('Room type not found');
    return found.hotelId;
  }

  async create(actor: AuthenticatedSession, input: CreateRoomTypeInput) {
    const hotelId = objectId(input.hotelId);
    const amenityIds = input.roomAmenities?.map(objectId) ?? [];
    const roomTypeSlug = makeSlug(input.roomTypeName);
    const [model, amenities, countries] = await Promise.all([
      this.model(),
      this.amenities(),
      this.database.getModel('Country', CountrySchema),
    ]);
    return this.access.write(actor, hotelId, async (hotel, session) => {
      await this.media.requireLocalImages(
        input.roomImages,
        'rooms',
        hotel.hotelSlug,
        roomTypeSlug,
      );
      const roomCurrency =
        input.roomCurrency ??
        (
          await countries
            .findById(hotel.countryId)
            .select('countryCurrency')
            .session(session)
            .lean()
        )?.countryCurrency;
      if (!roomCurrency)
        throw new BadRequestException('A room currency is required');
      const fields = {
        ...allowedUpdate(input, editable),
        translations: translationsForInsert(input.translations, CATALOG_TEXT),
        roomCurrency,
        roomTypeSlug,
        hotelId,
        ...(hotel.propertyClassification ===
          PropertyClassification.BRAND_DEMO && { isDemo: true }),
        roomAmenities: amenityIds,
      };
      validateDetails({
        roomMaxAdults: input.roomMaxAdults,
        roomMaxChildren: input.roomMaxChildren,
        roomMaxGuests: input.roomMaxGuests,
        roomBasePrice: input.roomBasePrice,
        roomCurrency,
        roomImages: input.roomImages ?? [],
      });
      await this.validateAmenities(amenities, amenityIds, false, session);
      const [room] = await rejectDuplicate(
        model.create([fields], { session }),
        'Room type slug already exists for this hotel',
      );
      return toRoomType(room.toObject());
    });
  }

  async update(
    actor: AuthenticatedSession,
    id: string,
    input: UpdateRoomTypeInput,
  ) {
    const _id = objectId(id);
    const [model, amenities, rooms, hotelId] = await Promise.all([
      this.model(),
      this.amenities(),
      this.rooms(),
      this.hotelForRoomType(_id),
    ]);
    const requestedAmenities = input.roomAmenities?.map(objectId);
    return this.access.write(actor, hotelId, async (hotel, session) => {
      const scope = { _id, hotelId };
      const current = await model.findOne(scope).session(session).lean();
      if (!current) throw new NotFoundException('Room type not found');
      if (current.roomStatus === RoomTypeStatus.ARCHIVED)
        throw new ConflictException('Restore the room type before editing it');
      if (
        input.roomCurrency !== undefined &&
        input.roomCurrency !== current.roomCurrency &&
        input.roomBasePrice === undefined
      ) {
        throw new BadRequestException(
          'Changing currency requires a new price in that currency’s minor units',
        );
      }
      const fields = {
        ...allowedUpdate(input, editable),
        ...(requestedAmenities && { roomAmenities: requestedAmenities }),
      };
      const next = { ...current, ...fields };
      if (
        next.roomMaxAdults < current.roomMaxAdults ||
        next.roomMaxChildren < current.roomMaxChildren ||
        next.roomMaxGuests < current.roomMaxGuests
      )
        await protectReservedInventory(
          this.database,
          { hotelId, roomTypeId: _id },
          session,
        );
      validateDetails(next);
      const active = current.roomStatus === RoomTypeStatus.ACTIVE;
      if (active) assertPublishable(next);
      await this.media.requireLocalImages(
        input.roomImages ?? (active ? current.roomImages : undefined),
        'rooms',
        hotel.hotelSlug,
        current.roomTypeSlug,
      );
      if (requestedAmenities)
        await this.validateAmenities(
          amenities,
          requestedAmenities,
          active,
          session,
        );
      const updated = await model
        .findOneAndUpdate(
          scope,
          translationUpdate(fields, input.translations, CATALOG_TEXT),
          { returnDocument: 'after', runValidators: true, session },
        )
        .lean();
      if (!updated) throw new NotFoundException('Room type not found');
      return this.withCounts(updated, rooms, session);
    });
  }

  async changeStatus(
    actor: AuthenticatedSession,
    id: string,
    next: RoomTypeStatus,
  ) {
    this.access.requireAdmin(actor);
    const _id = objectId(id);
    const [model, amenities, rooms, hotels, hotelId] = await Promise.all([
      this.model(),
      this.amenities(),
      this.rooms(),
      this.hotels(),
      this.hotelForRoomType(_id),
    ]);
    return this.access.write(actor, hotelId, async (hotel, session) => {
      const scope = { _id, hotelId };
      const current = await model.findOne(scope).session(session).lean();
      if (!current) throw new NotFoundException('Room type not found');
      const permitted = {
        [RoomTypeStatus.ACTIVE]: [
          RoomTypeStatus.DRAFT,
          RoomTypeStatus.INACTIVE,
        ],
        [RoomTypeStatus.INACTIVE]: [RoomTypeStatus.ACTIVE],
        [RoomTypeStatus.ARCHIVED]: [
          RoomTypeStatus.DRAFT,
          RoomTypeStatus.ACTIVE,
          RoomTypeStatus.INACTIVE,
        ],
        [RoomTypeStatus.DRAFT]: [RoomTypeStatus.ARCHIVED],
      };
      if (!permitted[next].includes(current.roomStatus))
        throw new ConflictException('Invalid room type status transition');

      if (current.roomStatus === RoomTypeStatus.ACTIVE)
        await protectReservedInventory(
          this.database,
          { hotelId, roomTypeId: _id },
          session,
        );
      if (next === RoomTypeStatus.ACTIVE) {
        if (
          hotel.propertyClassification === PropertyClassification.BRAND_DEMO &&
          current.isDemo !== true
        )
          throw new BadRequestException(
            'Fictional properties require demo room types',
          );
        validateDetails(current);
        assertPublishable(current);
        await this.media.requireLocalImages(
          current.roomImages,
          'rooms',
          hotel.hotelSlug,
          current.roomTypeSlug,
        );
        const visible = await hotels
          .aggregate<{ _id: Types.ObjectId }>([
            { $match: { _id: hotelId, hotelStatus: HotelStatus.ACTIVE } },
            ...publicDestinations(),
            { $project: { _id: 1 } },
          ])
          .session(session);
        if (!visible.length)
          throw new BadRequestException(
            'Publication requires a publicly visible hotel',
          );
        await this.validateAmenities(
          amenities,
          current.roomAmenities,
          true,
          session,
        );
        if (
          !(await rooms
            .exists({
              hotelId,
              roomTypeId: _id,
              roomStatus: RoomStatus.ACTIVE,
              ...demoInventoryFilter(current.isDemo),
            })
            .session(session))
        ) {
          throw new BadRequestException(
            'Publication requires at least one active physical room',
          );
        }
      }

      const updated = await model
        .findOneAndUpdate(
          scope,
          { $set: { roomStatus: next } },
          {
            returnDocument: 'after',
            runValidators: true,
            session,
          },
        )
        .lean();
      if (!updated) throw new NotFoundException('Room type not found');
      return this.withCounts(updated, rooms, session);
    });
  }

  private async withCounts(
    room: RoomTypeRecord,
    rooms: Awaited<ReturnType<RoomTypeService['rooms']>>,
    session: ClientSession,
  ) {
    const inventoryRows = await rooms
      .aggregate<InventoryCounts>([
        { $match: { roomTypeId: room._id } },
        groupInventory,
      ])
      .session(session);
    return toRoomType({ ...room, inventoryRows });
  }

  private async publicHotelId(slug: string) {
    const hotels = await this.hotels();
    const [hotel] = await hotels.aggregate<{ _id: Types.ObjectId }>([
      {
        $match: {
          hotelSlug: validatedSlug(slug),
          hotelStatus: HotelStatus.ACTIVE,
        },
      },
      ...publicDestinations(),
      { $project: { _id: 1 } },
    ]);
    if (!hotel) throw new NotFoundException('Hotel not found');
    return hotel._id;
  }

  async publicBySlug(hotelSlug: string, roomTypeSlug: string, locale: Locale) {
    const hotelId = await this.publicHotelId(hotelSlug);
    const model = await this.model();
    const [record] = await model.aggregate<RoomTypeView>([
      {
        $match: {
          hotelId,
          roomTypeSlug: validatedSlug(roomTypeSlug),
          roomStatus: RoomTypeStatus.ACTIVE,
        },
      },
      ...publicRoomTypeRelations(),
      ...publicRoomAmenities(),
    ]);
    if (!record) throw new NotFoundException('Room type not found');
    return localizedRoomType(record, locale);
  }

  async publicList(slug: string, input: RoomTypeListInput, locale: Locale) {
    const hotelId = await this.publicHotelId(slug);
    return this.page(
      input,
      {
        ...roomTypeFilters(input, locale),
        hotelId,
        roomStatus: RoomTypeStatus.ACTIVE,
      },
      [],
      true,
      locale,
    );
  }

  managedList(actor: AuthenticatedSession, input: ManagedRoomTypeListInput) {
    return this.page(
      input,
      {
        ...roomTypeFilters(input),
        ...(input.hotelId && { hotelId: objectId(input.hotelId) }),
        ...(input.status && { roomStatus: input.status }),
      },
      this.access.ownedHotels(actor),
      false,
    );
  }

  async adminById(actor: AuthenticatedSession, id: string) {
    this.access.requireAdmin(actor);
    const model = await this.model();
    const [record] = await model.aggregate<RoomTypeView>([
      { $match: { _id: objectId(id) } },
      inventoryStage,
    ]);
    if (!record) throw new NotFoundException('Room type not found');
    return toRoomType(record);
  }

  private async page(
    input: RoomTypeListInput,
    filter: QueryFilter<RoomTypeRecord>,
    ownership: PipelineStage[],
    publicView: boolean,
    locale?: Locale,
  ) {
    const model = await this.model();
    const filterAmenities = publicView && !!input.amenityIds?.length;
    const items: PipelineStage.FacetPipelineStage[] = [
      { $skip: (input.page - 1) * input.pageSize },
      { $limit: input.pageSize },
    ];
    if (!publicView) items.push(inventoryStage);
    else if (!filterAmenities) items.push(...publicRoomAmenities());

    const [page] = await model.aggregate<{
      items: RoomTypeView[];
      counts: { total: number }[];
    }>([
      { $match: filter },
      { $sort: roomTypeSort(input) },
      ...ownership,
      ...(publicView ? publicRoomTypeRelations() : []),
      ...(filterAmenities ? publicRoomAmenities(input.amenityIds) : []),
      { $facet: { items, counts: [{ $count: 'total' }] } },
    ]);
    return {
      page: input.page,
      pageSize: input.pageSize,
      items: page.items.map((row) =>
        locale ? localizedRoomType(row, locale) : toRoomType(row),
      ),
      total: page.counts[0]?.total ?? 0,
    };
  }
}
