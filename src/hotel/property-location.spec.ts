import {
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import { locationChanges, precisionOf } from './property-location.js';

describe('property location evidence', () => {
  const hotelLocation = {
    type: 'Point' as const,
    coordinates: [37.61781, 55.75204],
  };
  const hotelLocationSource = 'https://fixture.example.test/location';

  it('uses verified catalog locations and excludes unverified pins', () => {
    expect(precisionOf({ hotelLocation, hotelCatalogKey: 'example' })).toBe(
      LocationPrecision.EXACT,
    );
    expect(precisionOf({ hotelLocation })).toBe(LocationPrecision.UNSPECIFIED);
    expect(
      precisionOf({
        hotelLocation,
        hotelCatalogKey: 'example',
        locationPrecision: LocationPrecision.UNSPECIFIED,
      }),
    ).toBe(LocationPrecision.UNSPECIFIED);
    expect(
      precisionOf({
        hotelLocation,
        locationPrecision: LocationPrecision.EXACT,
        hotelLocationSource,
        propertyClassification: PropertyClassification.BRAND_DEMO,
      }),
    ).toBe(LocationPrecision.CITY_LEVEL);
  });

  it('requires new evidence when exact coordinates change', () => {
    expect(
      locationChanges({ hotelLocation }, { hotelLocationSource }),
    ).toMatchObject({
      locationPrecision: LocationPrecision.UNSPECIFIED,
      hotelLocationSource: null,
    });
    expect(
      locationChanges({ hotelLocation, hotelLocationSource }),
    ).toMatchObject({
      locationPrecision: LocationPrecision.EXACT,
      hotelLocationSource,
    });
    expect(() =>
      locationChanges({
        locationPrecision: LocationPrecision.EXACT,
        hotelLocation,
      }),
    ).toThrow(/verification source/);
    expect(() =>
      locationChanges(
        { hotelLocation },
        { propertyClassification: PropertyClassification.BRAND_DEMO },
      ),
    ).toThrow(/catalog city/);
  });
});
