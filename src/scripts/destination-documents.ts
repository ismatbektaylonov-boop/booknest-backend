import type { Types } from 'mongoose';
import type { destinations } from './destination-data.js';
import {
  cityText,
  countryText,
  requireSeedText,
} from './localized-seed-data.js';

type SeedCountry = (typeof destinations)[number];

export function countrySeedDocument(country: SeedCountry) {
  return {
    countryCode: country.code,
    countryName: country.name,
    countrySlug: country.slug,
    countryCurrency: country.currency,
    countryDescription: country.description,
    countryFeatured: country.featured ?? false,
    translations: requireSeedText(countryText, country.code),
  };
}

export function citySeedDocument(
  country: SeedCountry,
  index: number,
  countryId: Types.ObjectId,
) {
  const [name, slug, latitude, longitude, description, timezone] =
    country.cities[index];
  return {
    countryId,
    citySlug: slug,
    cityName: name,
    cityLatitude: latitude,
    cityLongitude: longitude,
    cityTimezone: timezone ?? country.timezone,
    cityDescription: description,
    cityFeatured: index === 0,
    translations: requireSeedText(cityText, slug),
  };
}
