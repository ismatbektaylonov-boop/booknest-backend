import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Types } from 'mongoose';
import { validatedSlug } from '../common/catalog/catalog.js';
import type { Environment } from '../config/environment.js';
import { DatabaseService } from '../database/database.service.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import { publicDestinations } from '../hotel/hotel.queries.js';
import { HotelSchema } from '../hotel/hotel.schema.js';
import type { Locale } from '../i18n/locale.js';
import { RoomTypeStatus } from '../room-type/room-type.enums.js';
import { RoomTypeSchema } from '../room-type/room-type.schema.js';
import {
  buildOfferCriteria,
  estimatedStayPrice,
  requireLocalCheckIn,
  type OfferCriteria,
  type OfferInput,
  type StayRange,
} from './availability.criteria.js';
import type {
  AvailableRoomTypesInput,
  CheckRoomAvailabilityInput,
} from './availability.dto.js';
import type {
  AvailableRoomTypePage,
  RoomAvailability,
} from './availability.model.js';
import {
  qualifyRoomTypes,
  toOffer,
  withOfferAmenities,
  type OfferRecord,
} from './availability.queries.js';
import { RoomNightOccupancySchema } from './room-night-occupancy.schema.js';

type VisibleHotel = {
  _id: Types.ObjectId;
  hotelTimezone: string;
  propertyClassification?: PropertyClassification;
};
type OfferPageRow = { offer: OfferRecord[]; counts: { total: number }[] };
type DatedOfferCriteria = OfferCriteria & { stay: StayRange };
const QUERY_TIMEOUT_MS = 15_000;

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  criteria(input: OfferInput, requiredDates: true): DatedOfferCriteria;
  criteria(input: OfferInput, requiredDates?: boolean): OfferCriteria;
  criteria(input: OfferInput, requiredDates = false): OfferCriteria {
    return buildOfferCriteria(
      input,
      requiredDates,
      this.config.get('MAX_STAY_NIGHTS', { infer: true }),
      new Date(),
    );
  }

  async prepareOccupancy(criteria: OfferCriteria): Promise<void> {
    if (criteria.stay) {
      await this.database.getModel(
        'RoomNightOccupancy',
        RoomNightOccupancySchema,
      );
    }
  }

  async getAvailableRoomTypes(
    input: AvailableRoomTypesInput,
    locale: Locale,
  ): Promise<AvailableRoomTypePage> {
    const criteria = this.criteria(input, true);
    const hotel = await this.hotelForStay(input.hotelSlug, criteria);
    const { page, pageSize } = input;
    const model = await this.database.getModel('RoomType', RoomTypeSchema);
    const rows = await model
      .aggregate<OfferPageRow>([
        {
          $match: {
            hotelId: hotel._id,
            ...(hotel.propertyClassification ===
              PropertyClassification.BRAND_DEMO && { isDemo: true }),
          },
        },
        ...qualifyRoomTypes(criteria),
        { $project: { roomTypeName: 1 } },
        {
          $facet: {
            selected: [
              { $sort: { roomTypeName: 1, _id: 1 } },
              { $skip: (page - 1) * pageSize },
              { $limit: pageSize },
              { $project: { _id: 1 } },
            ],
            counts: [{ $count: 'total' }],
          },
        },
        { $unwind: { path: '$selected', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'roomtypes',
            localField: 'selected._id',
            foreignField: '_id',
            as: 'offer',
            pipeline: withOfferAmenities(),
          },
        },
      ])
      .option({ maxTimeMS: QUERY_TIMEOUT_MS });
    return {
      items: rows.flatMap(({ offer }) =>
        offer.map((record) => toOffer(record, locale, criteria)),
      ),
      total: rows[0]?.counts[0]?.total ?? 0,
      page,
      pageSize,
    };
  }

  async checkRoomAvailability(
    input: CheckRoomAvailabilityInput,
  ): Promise<RoomAvailability> {
    const criteria = this.criteria(input, true);
    const roomTypeSlug = validatedSlug(input.roomTypeSlug);
    const hotel = await this.hotelForStay(input.hotelSlug, criteria);
    const eligibleType = {
      hotelId: hotel._id,
      roomTypeSlug,
      roomStatus: RoomTypeStatus.ACTIVE,
      ...(hotel.propertyClassification ===
        PropertyClassification.BRAND_DEMO && { isDemo: true }),
    };
    const model = await this.database.getModel('RoomType', RoomTypeSchema);
    const [result] = await model
      .aggregate<{
        roomType: { roomCurrency: string; isDemo?: boolean }[];
        offer: { roomBasePrice: number }[];
      }>([
        { $match: eligibleType },
        {
          $facet: {
            roomType: [{ $project: { roomCurrency: 1, isDemo: 1 } }],
            offer: [
              ...qualifyRoomTypes(criteria, false),
              { $project: { roomBasePrice: 1 } },
            ],
          },
        },
      ])
      .option({ maxTimeMS: QUERY_TIMEOUT_MS });
    const roomType = result?.roomType[0];
    if (!roomType) throw new NotFoundException('Room type not found');
    const nightlyPrice = result.offer[0]?.roomBasePrice ?? null;
    const { checkIn, checkOut, nights } = criteria.stay;
    const { rooms } = criteria;
    return {
      available: nightlyPrice !== null,
      isDemo: roomType.isDemo === true,
      checkIn,
      checkOut,
      nights,
      rooms,
      currency: roomType.roomCurrency,
      nightlyPrice,
      estimatedTotalPrice:
        nightlyPrice === null
          ? null
          : estimatedStayPrice(nightlyPrice, rooms, nights),
    };
  }

  private async hotelForStay(
    hotelSlug: string,
    criteria: DatedOfferCriteria,
  ): Promise<VisibleHotel> {
    const slug = validatedSlug(hotelSlug);
    const model = await this.database.getModel('Hotel', HotelSchema);
    const [hotel] = await model
      .aggregate<VisibleHotel>([
        { $match: { hotelSlug: slug, hotelStatus: HotelStatus.ACTIVE } },
        ...publicDestinations(),
        { $project: { hotelTimezone: 1, propertyClassification: 1 } },
        { $limit: 1 },
      ])
      .option({ maxTimeMS: QUERY_TIMEOUT_MS });
    if (!hotel) throw new NotFoundException('Hotel not found');
    requireLocalCheckIn(criteria.stay, criteria.now, hotel.hotelTimezone);
    await this.prepareOccupancy(criteria);
    return hotel;
  }
}
