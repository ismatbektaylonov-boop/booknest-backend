import { BadRequestException, Injectable } from '@nestjs/common';
import type { InferSchemaType, Types } from 'mongoose';
import type { AmenitySchema } from '../amenity/amenity.schema.js';
import {
  toOffer,
  type OfferRecord,
} from '../availability/availability.queries.js';
import { AvailabilityService } from '../availability/availability.service.js';
import {
  hotelLocalDate,
  type OfferCriteria,
} from '../availability/availability.criteria.js';
import type { CategorySchema } from '../category/category.schema.js';
import { CitySchema } from '../city/city.schema.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { CountrySchema } from '../country/country.schema.js';
import { DatabaseService } from '../database/database.service.js';
import {
  localizedHotel,
  type HotelViewRecord,
} from '../hotel/hotel.queries.js';
import { HotelSchema } from '../hotel/hotel.schema.js';
import type { Locale } from '../i18n/locale.js';
import { localizedFields, type Translations } from '../i18n/translated-text.js';
import {
  SearchSort,
  type SearchHotelsInput,
  type SearchSuggestionsInput,
} from './search.dto.js';
import type { HotelSearchPage, SearchSuggestions } from './search.model.js';
import {
  hotelSearchPipeline,
  sortsByPrice,
  suggestionsPipeline,
} from './search.queries.js';

type CatalogDocument<T> = T & { _id: Types.ObjectId };
type SearchHotelRecord = HotelViewRecord & {
  country: CatalogDocument<InferSchemaType<typeof CountrySchema>>;
  city: CatalogDocument<InferSchemaType<typeof CitySchema>>;
  category: CatalogDocument<InferSchemaType<typeof CategorySchema>>;
  activeAmenities: CatalogDocument<InferSchemaType<typeof AmenitySchema>>[];
};

interface SearchRow {
  selected?: {
    offerCount: number;
    offerIds: Types.ObjectId[];
    distanceKm?: number;
  };
  counts: { total: number }[];
  hotels: SearchHotelRecord[];
  offers: OfferRecord[];
}

interface SuggestionRecord {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  countrySlug?: string;
  translations?: Translations;
}

const QUERY_TIMEOUT_MS = 15_000;

function withStringId<T>(record: CatalogDocument<T>) {
  return { ...record, _id: record._id.toHexString() };
}

function localizedSearchResult(
  row: SearchRow,
  locale: Locale,
  criteria: OfferCriteria,
) {
  const [record] = row.hotels;
  if (!row.selected || !record) return [];

  const { country, city, category, activeAmenities, ...hotel } = record;
  const offersById = new Map(
    row.offers.map((offer) => [offer._id.toHexString(), offer]),
  );
  const offers = row.selected.offerIds.flatMap((id) => {
    const offer = offersById.get(id.toHexString());
    return offer ? [toOffer(offer, locale, criteria)] : [];
  });
  return [
    {
      hotel: localizedHotel(hotel, locale),
      country: localizedFields(withStringId(country), locale, {
        name: 'countryName',
        description: 'countryDescription',
      }),
      city: localizedFields(
        { ...withStringId(city), countryId: city.countryId.toHexString() },
        locale,
        {
          name: 'cityName',
          description: 'cityDescription',
        },
      ),
      category: localizedFields(withStringId(category), locale, {
        name: 'categoryName',
        description: 'categoryDescription',
      }),
      amenities: activeAmenities.map((amenity) =>
        localizedFields(withStringId(amenity), locale, {
          name: 'amenityName',
          description: 'amenityDescription',
        }),
      ),
      offers,
      offerCount: row.selected.offerCount,
      distanceKm: row.selected.distanceKm,
    },
  ];
}

@Injectable()
export class SearchService {
  constructor(
    private readonly database: DatabaseService,
    private readonly availability: AvailabilityService,
  ) {}

  async searchHotels(
    input: SearchHotelsInput,
    locale: Locale,
  ): Promise<HotelSearchPage> {
    const criteria = this.availability.criteria(input);
    if (
      (input.countryId && input.countrySlug) ||
      (input.cityId && input.citySlug)
    ) {
      throw new BadRequestException(
        'Use either an ID or a slug for each destination filter',
      );
    }
    if (sortsByPrice(input.sort) && !criteria.currency) {
      throw new BadRequestException(
        'A currency filter is required when sorting by price',
      );
    }
    if (input.sort === SearchSort.DISTANCE_ASC && !input.geo) {
      throw new BadRequestException(
        'Coordinates and radius are required when sorting by distance',
      );
    }

    const [hotels, eligibleTimezones] = await Promise.all([
      this.database.getModel('Hotel', HotelSchema),
      this.eligibleTimezones(criteria),
      this.availability.prepareOccupancy(criteria),
    ]);
    const pipeline = hotelSearchPipeline(
      input,
      locale,
      criteria,
      eligibleTimezones,
    );
    const rows = await hotels
      .aggregate<SearchRow>(pipeline)
      .allowDiskUse(true)
      .option({ maxTimeMS: QUERY_TIMEOUT_MS });
    return {
      items: rows.flatMap((row) =>
        localizedSearchResult(row, locale, criteria),
      ),
      total: rows[0]?.counts[0]?.total ?? 0,
      page: input.page,
      pageSize: input.pageSize,
      dateAware: criteria.stay !== undefined,
    };
  }

  private async eligibleTimezones({ stay, now }: OfferCriteria) {
    // UTC+14 advances first. Dates on or after its local date qualify in every zone.
    if (!stay || stay.checkIn >= hotelLocalDate(now, 'Pacific/Kiritimati'))
      return;
    // Resolve each stored IANA zone once, with the same Intl rules as exact availability.
    const cities = await this.database.getModel('City', CitySchema);
    const zones = await cities
      .aggregate<{ _id: string }>([
        { $match: { cityStatus: CatalogStatus.ACTIVE } },
        { $group: { _id: { $toLower: '$cityTimezone' } } },
      ])
      .option({ maxTimeMS: QUERY_TIMEOUT_MS });
    return zones
      .map((zone) => zone._id)
      .filter((zone) => stay.checkIn >= hotelLocalDate(now, zone));
  }

  async getSearchSuggestions(
    { search, limit }: SearchSuggestionsInput,
    locale: Locale,
  ): Promise<SearchSuggestions> {
    const [countries, cities, hotels] = await Promise.all([
      this.database.getModel('Country', CountrySchema),
      this.database.getModel('City', CitySchema),
      this.database.getModel('Hotel', HotelSchema),
    ]);
    const results = await Promise.all([
      countries
        .aggregate<SuggestionRecord>(
          suggestionsPipeline('country', search, locale, limit),
        )
        .option({ maxTimeMS: QUERY_TIMEOUT_MS }),
      cities
        .aggregate<SuggestionRecord>(
          suggestionsPipeline('city', search, locale, limit),
        )
        .option({ maxTimeMS: QUERY_TIMEOUT_MS }),
      hotels
        .aggregate<SuggestionRecord>(
          suggestionsPipeline('hotel', search, locale, limit),
        )
        .option({ maxTimeMS: QUERY_TIMEOUT_MS }),
    ]);
    const [countrySuggestions, citySuggestions, hotelSuggestions] = results.map(
      (rows) =>
        rows.map((row) =>
          localizedFields(withStringId(row), locale, { name: 'name' }),
        ),
    );
    return {
      countries: countrySuggestions,
      cities: citySuggestions,
      hotels: hotelSuggestions,
    };
  }
}
