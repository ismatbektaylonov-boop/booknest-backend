import type { PipelineStage } from 'mongoose';
import type { OfferCriteria } from '../availability/availability.criteria.js';
import {
  qualifyRoomTypes,
  withOfferAmenities,
} from '../availability/availability.queries.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { objectId, validatedSlug } from '../common/catalog/catalog.js';
import { HotelStatus } from '../hotel/hotel.enums.js';
import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import { exactHotelLocations } from '../hotel/property-location.js';
import {
  propertyFilters,
  publicAmenities,
  publicDestinations,
} from '../hotel/hotel.queries.js';
import type { Locale } from '../i18n/locale.js';
import { localizedSearch } from '../i18n/translated-text.js';
import { RoomTypeStatus } from '../room-type/room-type.enums.js';
import { SearchSort, type SearchHotelsInput } from './search.dto.js';

const MAX_OFFERS_PER_HOTEL = 20;

export function sortsByPrice(sort: SearchSort): boolean {
  return sort === SearchSort.PRICE_ASC || sort === SearchSort.PRICE_DESC;
}

const hotelSorts: Record<SearchSort, Record<string, 1 | -1>> = {
  [SearchSort.NEWEST]: { createdAt: -1, _id: -1 },
  [SearchSort.NAME_ASC]: { hotelName: 1, _id: 1 },
  [SearchSort.NAME_DESC]: { hotelName: -1, _id: 1 },
  [SearchSort.PRICE_ASC]: { lowestNightlyPrice: 1, _id: 1 },
  [SearchSort.PRICE_DESC]: { lowestNightlyPrice: -1, _id: 1 },
  [SearchSort.STARS_DESC]: { hotelStars: -1, _id: 1 },
  [SearchSort.DISTANCE_ASC]: { distanceKm: 1, _id: 1 },
};

function hotelMatch(input: SearchHotelsInput, locale: Locale): PipelineStage {
  const {
    countryId,
    cityId,
    categoryIds,
    stars,
    featured,
    hotelAmenityIds,
    geo,
  } = input;
  const match = {
    hotelStatus: HotelStatus.ACTIVE,
    ...propertyFilters(input),
    ...(countryId && { countryId: objectId(countryId) }),
    ...(cityId && { cityId: objectId(cityId) }),
    ...(categoryIds && { categoryId: { $in: categoryIds.map(objectId) } }),
    ...(stars && { hotelStars: { $in: stars } }),
    ...(featured !== undefined && { hotelFeatured: featured }),
    ...(hotelAmenityIds && {
      hotelAmenities: { $all: hotelAmenityIds.map(objectId) },
    }),
    ...localizedSearch(input.hotelName, locale, ['hotelName']),
  };
  if (!geo) return { $match: match };

  return {
    $geoNear: {
      near: { type: 'Point', coordinates: [geo.longitude, geo.latitude] },
      key: 'hotelLocation',
      distanceField: 'distanceKm',
      maxDistance: geo.radiusKm * 1000,
      distanceMultiplier: 0.001,
      spherical: true,
      query: { $and: [match, exactHotelLocations] },
    },
  };
}

function eligibleOffers(
  criteria: OfferCriteria,
  sort: SearchSort,
): PipelineStage[] {
  const offerSort: Record<string, 1 | -1> = criteria.currency
    ? { roomBasePrice: 1, _id: 1 }
    : { roomTypeName: 1, _id: 1 };

  return [
    {
      $lookup: {
        from: 'roomtypes',
        localField: '_id',
        foreignField: 'hotelId',
        as: 'eligible',
        let: {
          demoProperty: {
            $eq: ['$propertyClassification', PropertyClassification.BRAND_DEMO],
          },
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $ne: ['$$demoProperty', true] },
                  { $eq: ['$isDemo', true] },
                ],
              },
            },
          },
          ...qualifyRoomTypes(criteria),
          { $project: { roomTypeName: 1, roomBasePrice: 1 } },
          {
            $facet: {
              offers: [
                { $sort: offerSort },
                { $limit: MAX_OFFERS_PER_HOTEL },
                { $project: { _id: 1 } },
              ],
              summary: [
                {
                  $group: {
                    _id: null,
                    total: { $sum: 1 },
                    ...(sortsByPrice(sort) && {
                      lowestNightlyPrice: { $min: '$roomBasePrice' },
                    }),
                  },
                },
              ],
            },
          },
        ],
      },
    },
    { $set: { eligible: { $first: '$eligible' } } },
    { $match: { 'eligible.summary.0': { $exists: true } } },
    {
      $project: {
        hotelName: 1,
        hotelStars: 1,
        createdAt: 1,
        distanceKm: 1,
        offerCount: { $first: '$eligible.summary.total' },
        lowestNightlyPrice: { $first: '$eligible.summary.lowestNightlyPrice' },
        offerIds: '$eligible.offers._id',
      },
    },
  ];
}

export function hotelSearchPipeline(
  input: SearchHotelsInput,
  locale: Locale,
  criteria: OfferCriteria,
  eligibleTimezones?: readonly string[],
): PipelineStage[] {
  const {
    countrySlug,
    citySlug,
    destination,
    hotelAmenityIds,
    page,
    pageSize,
    sort,
  } = input;
  return [
    hotelMatch(input, locale),
    ...publicDestinations(Boolean(countrySlug || citySlug || destination)),
    {
      $match: {
        ...(countrySlug && {
          'country.countrySlug': validatedSlug(countrySlug),
        }),
        ...(citySlug && { 'city.citySlug': validatedSlug(citySlug) }),
        ...localizedSearch(
          destination,
          locale,
          [
            'country.countryName',
            'country.countryCode',
            'country.countrySlug',
            'city.cityName',
            'city.citySlug',
          ],
          ['country', 'city'],
        ),
        ...(eligibleTimezones && {
          $expr: { $in: [{ $toLower: '$hotelTimezone' }, eligibleTimezones] },
        }),
      },
    },
    ...(hotelAmenityIds ? publicAmenities(hotelAmenityIds) : []),
    ...eligibleOffers(criteria, sort),
    { $sort: hotelSorts[sort] },
    {
      $facet: {
        selected: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        counts: [{ $count: 'total' }],
      },
    },
    // Keep the facet compact and hydrate each result as a separate BSON document.
    { $unwind: { path: '$selected', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'hotels',
        localField: 'selected._id',
        foreignField: '_id',
        as: 'hotels',
        pipeline: [
          {
            $match: {
              hotelStatus: HotelStatus.ACTIVE,
              ...(input.geo && exactHotelLocations),
            },
          },
          ...publicDestinations(true),
          ...publicAmenities(undefined, true),
        ],
      },
    },
    {
      $lookup: {
        from: 'roomtypes',
        localField: 'selected.offerIds',
        foreignField: '_id',
        as: 'offers',
        pipeline: [
          { $match: { roomStatus: RoomTypeStatus.ACTIVE } },
          ...withOfferAmenities(),
        ],
      },
    },
  ];
}

type SuggestionKind = 'country' | 'city' | 'hotel';

export function suggestionsPipeline(
  kind: SuggestionKind,
  search: string,
  locale: Locale,
  limit: number,
): PipelineStage[] {
  const name = `${kind}Name`;
  const slug = `${kind}Slug`;
  return [
    {
      $match: {
        [`${kind}Status`]:
          kind === 'hotel' ? HotelStatus.ACTIVE : CatalogStatus.ACTIVE,
        ...localizedSearch(
          search,
          locale,
          [
            name,
            slug,
            ...(kind === 'country' ? ['countryCode'] : []),
            ...(kind === 'hotel' ? ['hotelDescription'] : []),
          ],
          [''],
          kind === 'hotel' ? ['name', 'description'] : ['name'],
        ),
      },
    },
    ...(kind === 'hotel' ? publicDestinations(true) : []),
    ...(kind === 'city' ? citySuggestionCountry() : []),
    { $sort: { [name]: 1, _id: 1 } },
    { $limit: limit },
    {
      $project: {
        name: `$${name}`,
        slug: `$${slug}`,
        translations: 1,
        countrySlug: '$country.countrySlug',
      },
    },
  ];
}

function citySuggestionCountry(): PipelineStage[] {
  return [
    {
      $lookup: {
        from: 'countries',
        localField: 'countryId',
        foreignField: '_id',
        as: 'country',
        pipeline: [
          { $match: { countryStatus: CatalogStatus.ACTIVE } },
          { $project: { countrySlug: 1 } },
        ],
      },
    },
    { $match: { 'country.0': { $exists: true } } },
    { $set: { country: { $first: '$country' } } },
  ];
}
