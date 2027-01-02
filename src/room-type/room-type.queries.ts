import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import { matchingDemoInventory } from '../room/demo-inventory.js';
import type { Locale } from '../i18n/locale.js';
import { localizedFields, localizedSearch } from '../i18n/translated-text.js';
import { BadRequestException } from '@nestjs/common';
import type { PipelineStage } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { objectId } from '../common/catalog/catalog.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import { publicDestinations } from '../hotel/hotel.queries.js';
import { RoomStatus } from '../room/room.enums.js';
import { currencyMinorUnits } from './room-currencies.js';
import type { RoomTypeListInput } from './room-type.dto.js';
import { RoomTypeSort } from './room-type.enums.js';
import type { RoomTypeRecord } from './room-type.schema.js';

export function roomTypeFilters(input: RoomTypeListInput, locale?: Locale) {
  const groupSize =
    input.adults !== undefined || input.children !== undefined
      ? (input.adults ?? 1) + (input.children ?? 0)
      : 0;
  const guests = Math.max(groupSize, input.guests ?? 0);
  return {
    ...localizedSearch(input.search, locale, [
      'roomTypeName',
      'roomTypeSlug',
      'roomDescription',
    ]),
    ...(input.currency && { roomCurrency: input.currency }),
    ...(input.adults !== undefined && {
      roomMaxAdults: { $gte: input.adults },
    }),
    ...(input.children !== undefined && {
      roomMaxChildren: { $gte: input.children },
    }),
    ...(guests && { roomMaxGuests: { $gte: guests } }),
    ...(input.amenityIds && {
      roomAmenities: { $all: input.amenityIds.map(objectId) },
    }),
  };
}

export function roomTypeSort(
  input: Pick<RoomTypeListInput, 'currency' | 'sort'>,
): Record<string, 1 | -1> {
  const { sort, currency } = input;
  if (sort === RoomTypeSort.PRICE_ASC || sort === RoomTypeSort.PRICE_DESC) {
    if (!currency)
      throw new BadRequestException(
        'A currency filter is required when sorting by price',
      );
    const direction = sort === RoomTypeSort.PRICE_ASC ? 1 : -1;
    return { roomBasePrice: direction, _id: direction };
  }
  const direction = sort === RoomTypeSort.NAME_DESC ? -1 : 1;
  return { roomTypeName: direction, _id: direction };
}

export function publicRoomTypeRelations(): PipelineStage[] {
  return [
    {
      $lookup: {
        from: 'hotels',
        localField: 'hotelId',
        foreignField: '_id',
        as: 'visibleHotel',
        let: { demoRoom: { $eq: ['$isDemo', true] } },
        pipeline: [
          {
            $match: {
              hotelStatus: HotelStatus.ACTIVE,
              $expr: {
                $or: [
                  {
                    $ne: [
                      '$propertyClassification',
                      PropertyClassification.BRAND_DEMO,
                    ],
                  },
                  { $eq: ['$$demoRoom', true] },
                ],
              },
            },
          },
          ...publicDestinations(),
          { $project: { _id: 1 } },
        ],
      },
    },
    { $match: { 'visibleHotel.0': { $exists: true } } },
    {
      $lookup: {
        from: 'rooms',
        localField: '_id',
        foreignField: 'roomTypeId',
        as: 'operationalRoom',
        let: { demoInventory: { $ifNull: ['$isDemo', false] } },
        pipeline: [
          {
            $match: {
              roomStatus: RoomStatus.ACTIVE,
              $expr: matchingDemoInventory,
            },
          },
          { $limit: 1 },
          { $project: { _id: 1 } },
        ],
      },
    },
    { $match: { 'operationalRoom.0': { $exists: true } } },
    { $unset: ['visibleHotel', 'operationalRoom'] },
  ];
}

export function publicRoomAmenities(
  filter?: string[],
): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: 'amenities',
        localField: 'roomAmenities',
        foreignField: '_id',
        as: 'visibleAmenities',
        pipeline: [
          { $match: { amenityStatus: CatalogStatus.ACTIVE } },
          { $project: { _id: 1 } },
        ],
      },
    },
    {
      $set: {
        roomAmenities: {
          $filter: {
            input: '$roomAmenities',
            as: 'id',
            cond: { $in: ['$$id', '$visibleAmenities._id'] },
          },
        },
      },
    },
    { $unset: 'visibleAmenities' },
    ...(filter?.length
      ? [{ $match: { roomAmenities: { $all: filter.map(objectId) } } }]
      : []),
  ];
}

export interface InventoryCounts {
  total: number;
  active: number;
  maintenance: number;
  outOfService: number;
  archived: number;
}
const emptyInventory: InventoryCounts = {
  total: 0,
  active: 0,
  maintenance: 0,
  outOfService: 0,
  archived: 0,
};

export const groupInventory: PipelineStage.Group = {
  $group: {
    _id: null,
    total: { $sum: 1 },
    active: {
      $sum: { $cond: [{ $eq: ['$roomStatus', RoomStatus.ACTIVE] }, 1, 0] },
    },
    maintenance: {
      $sum: { $cond: [{ $eq: ['$roomStatus', RoomStatus.MAINTENANCE] }, 1, 0] },
    },
    outOfService: {
      $sum: {
        $cond: [{ $eq: ['$roomStatus', RoomStatus.OUT_OF_SERVICE] }, 1, 0],
      },
    },
    archived: {
      $sum: { $cond: [{ $eq: ['$roomStatus', RoomStatus.ARCHIVED] }, 1, 0] },
    },
  },
};

export const inventoryStage: PipelineStage.Lookup = {
  $lookup: {
    from: 'rooms',
    localField: '_id',
    foreignField: 'roomTypeId',
    as: 'inventoryRows',
    pipeline: [groupInventory],
  },
};

export type RoomTypeView = RoomTypeRecord & {
  inventoryRows?: InventoryCounts[];
};

export function toRoomType(record: RoomTypeView) {
  const {
    _id,
    hotelId,
    roomImages,
    roomAmenities,
    inventoryRows,
    demoSeedKey: _demoSeedKey,
    isDemo,
    ...fields
  } = record;
  return {
    ...fields,
    _id: _id.toHexString(),
    hotelId: hotelId.toHexString(),
    isDemo: isDemo === true,
    roomCurrencyMinorUnits: currencyMinorUnits(record.roomCurrency),
    roomAmenities: roomAmenities.map((id) => id.toHexString()),
    roomImages: [...roomImages].sort((a, b) => a.sortOrder - b.sortOrder),
    inventory: inventoryRows?.[0] ?? emptyInventory,
  };
}

export function localizedRoomType(record: RoomTypeView, locale: Locale) {
  return localizedFields(toRoomType(record), locale, {
    name: 'roomTypeName',
    description: 'roomDescription',
  });
}
