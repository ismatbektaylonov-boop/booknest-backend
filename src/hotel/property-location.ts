import { BadRequestException } from '@nestjs/common';
import {
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import type { HotelRecord } from './hotel.schema.js';

type LocationRecord = Pick<
  HotelRecord,
  | 'propertyClassification'
  | 'locationPrecision'
  | 'hotelLocation'
  | 'hotelCatalogKey'
  | 'hotelLocationSource'
>;

export function propertyClassification(value?: PropertyClassification | null) {
  return value ?? PropertyClassification.EXTERNAL_CATALOG;
}

export function precisionOf(hotel: LocationRecord) {
  if (hotel.propertyClassification === PropertyClassification.BRAND_DEMO)
    return LocationPrecision.CITY_LEVEL;
  if (hotel.propertyClassification === PropertyClassification.MANAGED_PROPERTY)
    return LocationPrecision.UNSPECIFIED;
  if (hotel.locationPrecision === LocationPrecision.CITY_LEVEL)
    return LocationPrecision.CITY_LEVEL;
  if (
    hotel.hotelLocation &&
    ((hotel.locationPrecision === LocationPrecision.EXACT &&
      hotel.hotelLocationSource) ||
      (hotel.locationPrecision == null && hotel.hotelCatalogKey))
  )
    return LocationPrecision.EXACT;
  return LocationPrecision.UNSPECIFIED;
}

// Keep the same eligibility rule in the geoNear query and the public map fields.
export const exactHotelLocations = {
  propertyClassification: {
    $in: [null, PropertyClassification.EXTERNAL_CATALOG],
  },
  $or: [
    {
      locationPrecision: LocationPrecision.EXACT,
      hotelLocationSource: { $type: 'string', $ne: '' },
    },
    { locationPrecision: null, hotelCatalogKey: { $type: 'string', $ne: '' } },
  ],
};

export function locationChanges(
  input: {
    locationPrecision?: LocationPrecision;
    hotelLocation?: LocationRecord['hotelLocation'];
    hotelLocationSource?: string | null;
  },
  hotel?: LocationRecord,
) {
  if (
    input.locationPrecision === undefined &&
    input.hotelLocation === undefined &&
    input.hotelLocationSource === undefined
  )
    return {};
  if (hotel?.propertyClassification === PropertyClassification.BRAND_DEMO) {
    if (
      input.hotelLocation ||
      input.hotelLocationSource ||
      (input.locationPrecision &&
        input.locationPrecision !== LocationPrecision.CITY_LEVEL)
    )
      throw new BadRequestException(
        'Fictional branches use the catalog city as their location',
      );
    return {};
  }
  const location =
    input.hotelLocation === undefined
      ? hotel?.hotelLocation
      : input.hotelLocation;
  const source =
    input.hotelLocationSource === undefined && input.hotelLocation === undefined
      ? hotel?.hotelLocationSource
      : input.hotelLocationSource;
  const precision =
    input.locationPrecision ??
    (source && location
      ? LocationPrecision.EXACT
      : LocationPrecision.UNSPECIFIED);
  if (precision === LocationPrecision.EXACT && (!location || !source))
    throw new BadRequestException(
      'Exact locations require coordinates and an HTTPS verification source',
    );
  if (
    precision === LocationPrecision.CITY_LEVEL &&
    (input.hotelLocation || input.hotelLocationSource)
  )
    throw new BadRequestException(
      'City-level locations use the catalog city coordinates',
    );
  return {
    locationPrecision: precision,
    hotelLocation:
      precision === LocationPrecision.CITY_LEVEL ? null : (location ?? null),
    hotelLocationSource: precision === LocationPrecision.EXACT ? source : null,
  };
}
