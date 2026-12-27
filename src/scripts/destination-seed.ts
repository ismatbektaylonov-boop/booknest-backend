import type { Model, QueryFilter } from 'mongoose';
import {
  CATEGORY_NAME_COLLATION,
  CategorySchema,
} from '../category/category.schema.js';
import { CitySchema } from '../city/city.schema.js';
import { duplicateKey } from '../common/catalog/catalog.js';
import { CountrySchema } from '../country/country.schema.js';
import type { DatabaseService } from '../database/database.service.js';
import { categories, destinations } from './destination-data.js';

async function insertIfMissing<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  fields: object,
  collation?: typeof CATEGORY_NAME_COLLATION,
) {
  const now = new Date();
  try {
    return await model
      .findOneAndUpdate(
        filter,
        { $setOnInsert: { ...fields, createdAt: now, updatedAt: now } },
        {
          upsert: true,
          timestamps: false,
          returnDocument: 'after',
          runValidators: true,
          collation,
        },
      )
      .orFail()
      .lean();
  } catch (error) {
    if (duplicateKey(error)) {
      const existing = await model.findOne(filter, null, { collation }).lean();
      if (existing) return existing;
    }
    throw error;
  }
}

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
        },
      );
    }
  }

  for (const [index, [name, slug, description]] of categories.entries()) {
    await insertIfMissing(
      categoryModel,
      { $or: [{ categorySlug: slug }, { categoryName: name }] },
      {
        categoryName: name,
        categorySlug: slug,
        categoryDescription: description,
        categoryOrder: index + 1,
      },
      CATEGORY_NAME_COLLATION,
    );
  }
}
