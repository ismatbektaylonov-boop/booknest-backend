import {
  BrandStatus,
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import { precisionOf, propertyClassification } from './property-location.js';
import { InternalServerErrorException } from '@nestjs/common';
import type { Locale } from '../i18n/locale.js';
import {
  HOTEL_POLICY_TEXT,
  localizedFields,
  localizedSearch,
} from '../i18n/translated-text.js';
import type { PipelineStage, Types } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { objectId } from '../common/catalog/catalog.js';
import type { HotelListInput } from './hotel.dto.js';
import { HotelSort, type HotelStatus } from './hotel.enums.js';
import type { HotelRecord } from './hotel.schema.js';

export function hotelFilters(
  input: HotelListInput,
  status?: HotelStatus,
  featured = input.featured,
  locale?: Locale,
) {
  return {
    ...propertyFilters(input),
    ...(status && { hotelStatus: status }),
    ...(featured !== undefined && { hotelFeatured: featured }),
    ...(input.stars !== undefined && { hotelStars: input.stars }),
    ...(input.countryId && { countryId: objectId(input.countryId) }),
    ...(input.cityId && { cityId: objectId(input.cityId) }),
    ...(input.categoryId && { categoryId: objectId(input.categoryId) }),
    ...(input.amenityIds?.length && {
      hotelAmenities: { $all: input.amenityIds.map(objectId) },
    }),
    ...localizedSearch(
      input.search,
      locale,
      ['hotelName', 'hotelSlug', 'hotelDescription'],
      [''],
      ['name', 'description'],
    ),
  };
}

export function propertyFilters(input: {
  brandId?: string;
  propertyClassification?: PropertyClassification;
}) {
  return {
    ...(input.brandId && { brandId: objectId(input.brandId) }),
    ...(input.propertyClassification && {
      propertyClassification:
        input.propertyClassification === PropertyClassification.EXTERNAL_CATALOG
          ? { $in: [null, PropertyClassification.EXTERNAL_CATALOG] }
          : input.propertyClassification,
    }),
  };
}

export function hotelSort(sort = HotelSort.NEWEST): Record<string, 1 | -1> {
  switch (sort) {
    case HotelSort.NAME_ASC:
      return { hotelName: 1, _id: 1 };
    case HotelSort.NAME_DESC:
      return { hotelName: -1, _id: -1 };
    case HotelSort.STARS_ASC:
      return { hotelStars: 1, _id: 1 };
    case HotelSort.STARS_DESC:
      return { hotelStars: -1, _id: -1 };
    case HotelSort.NEWEST:
      return { createdAt: -1, _id: -1 };
  }
}

export function withCity(
  active = false,
  includeDetails = false,
): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: 'cities',
        localField: 'cityId',
        foreignField: '_id',
        as: 'city',
        pipeline: [
          ...(active ? [{ $match: { cityStatus: CatalogStatus.ACTIVE } }] : []),
          ...(!includeDetails
            ? [
                {
                  $project: {
                    cityTimezone: 1,
                    countryId: 1,
                    cityLongitude: 1,
                    cityLatitude: 1,
                  },
                },
              ]
            : []),
        ],
      },
    },
    ...(active
      ? [
          {
            $match: {
              'city.0': { $exists: true },
              $expr: { $eq: ['$countryId', { $first: '$city.countryId' }] },
            },
          },
        ]
      : []),
    {
      $set: {
        hotelTimezone: { $first: '$city.cityTimezone' },
        cityMarker: {
          $cond: [
            {
              $and: [
                { $isNumber: { $first: '$city.cityLongitude' } },
                { $isNumber: { $first: '$city.cityLatitude' } },
              ],
            },
            {
              type: 'Point',
              coordinates: [
                { $first: '$city.cityLongitude' },
                { $first: '$city.cityLatitude' },
              ],
            },
            null,
          ],
        },
      },
    },
    ...(includeDetails
      ? [{ $set: { city: { $first: '$city' } } }]
      : [{ $unset: 'city' }]),
  ];
}

export function publicDestinations(
  includeDetails = false,
): PipelineStage.FacetPipelineStage[] {
  const joins = [
    {
      collection: 'countries',
      field: 'countryId',
      status: 'countryStatus',
      as: 'country',
    },
    {
      collection: 'categories',
      field: 'categoryId',
      status: 'categoryStatus',
      as: 'category',
    },
  ];
  return [
    ...publicPropertyBrand(),
    ...withCity(true, includeDetails),
    ...joins.flatMap<PipelineStage.FacetPipelineStage>(
      ({ collection, field, status, as }) => [
        {
          $lookup: {
            from: collection,
            localField: field,
            foreignField: '_id',
            as,
            pipeline: [
              { $match: { [status]: CatalogStatus.ACTIVE } },
              ...(!includeDetails ? [{ $project: { _id: 1 } }] : []),
            ],
          },
        },
        { $match: { [`${as}.0`]: { $exists: true } } },
        ...(includeDetails
          ? [{ $set: { [as]: { $first: `$${as}` } } }]
          : [{ $unset: as }]),
      ],
    ),
  ];
}

export function publicPropertyBrand(): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $match: {
        propertyClassification: {
          $in: [
            null,
            PropertyClassification.EXTERNAL_CATALOG,
            PropertyClassification.BRAND_DEMO,
          ],
        },
      },
    },
    {
      $lookup: {
        from: 'hotelbrands',
        localField: 'brandId',
        foreignField: '_id',
        pipeline: [
          { $match: { status: BrandStatus.ACTIVE } },
          { $project: { isFictional: 1 } },
        ],
        as: 'activePropertyBrand',
      },
    },
    {
      $match: {
        $or: [
          {
            propertyClassification: {
              $in: [null, PropertyClassification.EXTERNAL_CATALOG],
            },
            brandId: null,
          },
          {
            propertyClassification: PropertyClassification.EXTERNAL_CATALOG,
            'activePropertyBrand.isFictional': false,
          },
          {
            propertyClassification: PropertyClassification.BRAND_DEMO,
            'activePropertyBrand.isFictional': true,
            'branch.disclosure': { $type: 'string', $ne: '' },
          },
        ],
      },
    },
    { $unset: 'activePropertyBrand' },
  ];
}

export function publicAmenities(
  filter?: string[],
  includeDetails = false,
): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: 'amenities',
        localField: 'hotelAmenities',
        foreignField: '_id',
        as: 'activeAmenities',
        pipeline: [
          { $match: { amenityStatus: CatalogStatus.ACTIVE } },
          ...(includeDetails
            ? [{ $sort: { amenityOrder: 1 as const, _id: 1 as const } }]
            : [{ $project: { _id: 1 } }]),
        ],
      },
    },
    {
      $set: {
        hotelAmenities: {
          $filter: {
            input: '$hotelAmenities',
            as: 'id',
            cond: { $in: ['$$id', '$activeAmenities._id'] },
          },
        },
      },
    },
    { $unset: includeDetails ? 'managerId' : ['activeAmenities', 'managerId'] },
    ...(filter?.length
      ? [{ $match: { hotelAmenities: { $all: filter.map(objectId) } } }]
      : []),
  ];
}

export type HotelViewRecord = Omit<HotelRecord, 'revision'> & {
  hotelTimezone?: string | null;
  cityMarker?: { type: string; coordinates: number[] } | null;
};

export function toHotel(record: HotelViewRecord) {
  const {
    _id,
    countryId,
    cityId,
    categoryId,
    managerId,
    hotelAmenities,
    hotelImages,
    brandId,
    branch,
    cityMarker,
    experienceSections,
    ...hotel
  } = record;
  const locationPrecision = precisionOf(record);
  return {
    ...hotel,
    propertyClassification: propertyClassification(
      record.propertyClassification,
    ),
    locationPrecision,
    mapLocation:
      locationPrecision === LocationPrecision.CITY_LEVEL
        ? cityMarker
        : locationPrecision === LocationPrecision.EXACT
          ? record.hotelLocation
          : null,
    branch:
      brandId && branch ? { ...branch, brandId: brandId.toHexString() } : null,
    experienceSections: experienceSections ?? [],
    _id: _id.toHexString(),
    countryId: countryId.toHexString(),
    cityId: cityId.toHexString(),
    categoryId: categoryId.toHexString(),
    managerId: managerId?.toHexString() ?? null,
    hotelAmenities: hotelAmenities.map((id: Types.ObjectId) =>
      id.toHexString(),
    ),
    hotelImages: [...hotelImages].sort(
      (left, right) => left.sortOrder - right.sortOrder,
    ),
  };
}

export function localizedHotel(record: HotelViewRecord, locale: Locale) {
  const { hotelStars } = record;
  if (hotelStars == null)
    throw new InternalServerErrorException(
      'Published hotel has no star classification',
    );
  const hotel = localizedFields(toHotel(record), locale, {
    name: 'hotelName',
    description: 'hotelDescription',
  });
  const translated = record.translations?.[locale];
  const policies = { ...hotel.hotelPolicies };
  for (const key of HOTEL_POLICY_TEXT) {
    const value = translated?.[key];
    if (value) policies[key] = value;
  }
  return {
    ...hotel,
    hotelStars,
    hotelAddress:
      hotel.propertyClassification === PropertyClassification.BRAND_DEMO
        ? null
        : hotel.hotelAddress,
    hotelLocation:
      hotel.locationPrecision === LocationPrecision.EXACT
        ? hotel.hotelLocation
        : null,
    branch:
      hotel.branch &&
      localizedFields(hotel.branch, locale, {
        architecture: 'architecture',
        interior: 'interior',
        disclosure: 'disclosure',
      }),
    experienceSections: hotel.experienceSections.map((section) =>
      localizedFields(section, locale, {
        name: 'title',
        description: 'description',
      }),
    ),
    hotelPolicies: Object.keys(policies).length
      ? policies
      : hotel.hotelPolicies,
  };
}
