import {
  citySeedDocument,
  countrySeedDocument,
} from './destination-documents.js';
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
import { categoryText, requireSeedText } from './localized-seed-data.js';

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
      countrySeedDocument(country),
    );

    for (const [index, [, slug]] of country.cities.entries()) {
      await insertIfMissing(
        cities,
        { countryId: record._id, citySlug: slug },
        citySeedDocument(country, index, record._id),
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
