import { matchingDemoInventory } from '../room/demo-inventory.js';
import { InternalServerErrorException } from '@nestjs/common';
import type { InferSchemaType, PipelineStage, Types } from 'mongoose';
import type { AmenitySchema } from '../amenity/amenity.schema.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { objectId } from '../common/catalog/catalog.js';
import type { Locale } from '../i18n/locale.js';
import { localizedFields } from '../i18n/translated-text.js';
import {
  currencyMinorUnits,
  ROOM_CURRENCIES,
} from '../room-type/room-currencies.js';
import { RoomTypeStatus } from '../room-type/room-type.enums.js';
import {
  localizedRoomType,
  publicRoomAmenities,
  type RoomTypeView,
} from '../room-type/room-type.queries.js';
import { RoomStatus } from '../room/room.enums.js';
import {
  estimatedStayPrice,
  type OfferCriteria,
  type StayRange,
} from './availability.criteria.js';
import type { AvailableRoomOffer } from './availability.model.js';
import { ROOM_NIGHT_OCCUPANCY_COLLECTION } from './room-night-occupancy.schema.js';

type OfferAmenityRecord = InferSchemaType<typeof AmenitySchema> & {
  _id: Types.ObjectId;
};
export type OfferRecord = RoomTypeView & {
  offerAmenities?: OfferAmenityRecord[];
};

export function capacityFilter({
  adults,
  children,
  rooms,
}: Pick<OfferCriteria, 'adults' | 'children' | 'rooms'>) {
  // Balancing adults across homogeneous rooms leaves the maximum aggregate child capacity.
  return {
    roomMaxAdults: { $gte: Math.ceil(adults / rooms) },
    roomMaxChildren: { $gte: Math.ceil(children / rooms) },
    roomMaxGuests: { $gte: Math.ceil((adults + children) / rooms) },
  };
}

export function excludeOccupiedRooms(
  { checkIn, checkOut }: StayRange,
  now: Date,
): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: ROOM_NIGHT_OCCUPANCY_COLLECTION,
        localField: '_id',
        foreignField: 'roomId',
        as: 'occupiedNights',
        pipeline: [
          {
            $match: {
              stayDate: { $gte: checkIn, $lt: checkOut },
              $or: [
                { holdExpiresAt: { $exists: false } },
                { holdExpiresAt: { $gt: now } },
              ],
            },
          },
          { $limit: 1 },
          { $project: { _id: 1 } },
        ],
      },
    },
    { $match: { 'occupiedNights.0': { $exists: false } } },
  ];
}

export function qualifyRoomTypes(
  criteria: OfferCriteria,
  limitToSafeEstimate = true,
): PipelineStage.FacetPipelineStage[] {
  const { rooms, currency, minPrice, maxPrice, roomAmenityIds, stay, now } =
    criteria;
  const maxSafePrice =
    stay && limitToSafeEstimate
      ? Math.floor(Number.MAX_SAFE_INTEGER / (rooms * stay.nights))
      : Number.MAX_SAFE_INTEGER;

  return [
    {
      $match: {
        roomStatus: RoomTypeStatus.ACTIVE,
        ...capacityFilter(criteria),
        roomBasePrice: {
          $gte: minPrice ?? 1,
          $lte: Math.min(maxPrice ?? maxSafePrice, maxSafePrice),
        },
        roomCurrency: currency ?? { $in: ROOM_CURRENCIES },
        ...(roomAmenityIds?.length && {
          roomAmenities: { $all: roomAmenityIds.map(objectId) },
        }),
      },
    },
    ...(roomAmenityIds?.length ? publicRoomAmenities(roomAmenityIds) : []),
    {
      $lookup: {
        from: 'rooms',
        localField: '_id',
        foreignField: 'roomTypeId',
        let: {
          offerHotelId: '$hotelId',
          demoInventory: { $ifNull: ['$isDemo', false] },
        },
        as: 'eligibleRooms',
        pipeline: [
          {
            $match: {
              roomStatus: RoomStatus.ACTIVE,
              $expr: {
                $and: [
                  { $eq: ['$hotelId', '$$offerHotelId'] },
                  matchingDemoInventory,
                ],
              },
            },
          },
          ...(stay ? excludeOccupiedRooms(stay, now) : []),
          { $limit: rooms },
          { $project: { _id: 1 } },
        ],
      },
    },
    { $match: { [`eligibleRooms.${rooms - 1}`]: { $exists: true } } },
    { $unset: 'eligibleRooms' },
  ];
}

export function withOfferAmenities(): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: 'amenities',
        localField: 'roomAmenities',
        foreignField: '_id',
        as: 'offerAmenities',
        pipeline: [
          { $match: { amenityStatus: CatalogStatus.ACTIVE } },
          { $sort: { amenityOrder: 1, _id: 1 } },
        ],
      },
    },
  ];
}

export function toOffer(
  record: OfferRecord,
  locale: Locale,
  criteria: OfferCriteria,
): AvailableRoomOffer {
  const { rooms, stay } = criteria;
  const {
    roomCurrency: currency,
    roomBasePrice: nightlyPrice,
    offerAmenities = [],
    ...fields
  } = record;
  const minorUnits = currencyMinorUnits(currency);
  if (minorUnits === undefined)
    throw new InternalServerErrorException('Invalid room currency');
  const roomAmenities = offerAmenities.map(({ _id, ...amenity }) =>
    localizedFields({ ...amenity, _id: _id.toHexString() }, locale, {
      name: 'amenityName',
      description: 'amenityDescription',
    }),
  );
  const visibleAmenityIds = new Set(roomAmenities.map(({ _id }) => _id));
  const roomType = localizedRoomType(
    { ...fields, roomCurrency: currency, roomBasePrice: nightlyPrice },
    locale,
  );
  return {
    roomType: {
      ...roomType,
      roomCurrencyMinorUnits: minorUnits,
      roomAmenities: roomType.roomAmenities.filter((id) =>
        visibleAmenityIds.has(id),
      ),
    },
    roomAmenities,
    nightlyPrice,
    currency,
    currencyMinorUnits: minorUnits,
    rooms,
    nights: stay?.nights ?? null,
    estimatedTotalPrice: stay
      ? estimatedStayPrice(nightlyPrice, rooms, stay.nights)
      : null,
  };
}
