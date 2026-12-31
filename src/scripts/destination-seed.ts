import {
  CATEGORY_NAME_COLLATION,
  CategorySchema,
} from '../category/category.schema.js';
import { CitySchema } from '../city/city.schema.js';
import { insertIfMissing } from './insert-if-missing.js';
import { CountrySchema } from '../country/country.schema.js';
import type { DatabaseService } from '../database/database.service.js';
import {
  categories,
  destinations,
  seedCategoryFilter,
} from './destination-data.js';
import {
  categoryText,
  cityText,
  countryText,
  requireSeedText,
} from './localized-seed-data.js';

export async function seedDestinations(database: DatabaseService) {
  const [countries, cities, categoryModel] = await Promise.all([
    database.getModel('Country', CountrySchema),
    database.getModel('City', CitySchema),
    database.getModel('Category', CategorySchema),
  ]);

  for (const country of destinations) {
    const record = await insertIfMissing(
      countries,
      { countryCode: country.code },
      {
        countryCode: country.code,
        countryName: country.name,
        countrySlug: country.slug,
        countryCurrency: country.currency,
        countryDescription: country.description,
        countryFeatured: country.featured ?? false,
        translations: requireSeedText(countryText, country.code),
      },
    );

    for (const [
      index,
      [name, slug, latitude, longitude, description, timezone],
    ] of country.cities.entries()) {
      await insertIfMissing(
        cities,
        { countryId: record._id, citySlug: slug },
        {
          cityName: name,
          cityLatitude: latitude,
          cityLongitude: longitude,
          cityTimezone: timezone ?? country.timezone,
          cityDescription: description,
          cityFeatured: index === 0,
          translations: requireSeedText(cityText, slug),
        },
      );
    }
  }

  for (const [index, [name, slug, description]] of categories.entries()) {
    await insertIfMissing(
      categoryModel,
      seedCategoryFilter(name, slug),
      {
        categoryName: name,
        categorySlug: slug,
        categoryDescription: description,
        categoryOrder: index + 1,
        translations: requireSeedText(categoryText, slug),
      },
      CATEGORY_NAME_COLLATION,
    );
  }
}
