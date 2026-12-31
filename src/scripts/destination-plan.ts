import type { mongo } from 'mongoose';
import { CATEGORY_NAME_COLLATION } from '../category/category.schema.js';
import {
  categories,
  destinations,
  seedCategoryFilter,
} from './destination-data.js';

export async function previewDestinationSeed(db: mongo.Db) {
  const countries = db.collection<{ countryCode: string; countrySlug: string }>(
    'countries',
  );
  const cities = db.collection<{ countryId: mongo.ObjectId; citySlug: string }>(
    'cities',
  );
  const categoryCollection = db.collection('categories');

  const [countryPlans, categoryPlans, counts] = await Promise.all([
    Promise.all(
      destinations.map(async ({ code, slug, cities: seedCities }) => {
        const country = await countries.findOne(
          { countryCode: code },
          { projection: { _id: 1 } },
        );
        const keys = seedCities.map(([, citySlug]) => citySlug);
        const cityKeys = keys.map((citySlug) => `${code}/${citySlug}`);
        if (!country) {
          const conflict = await countries.findOne(
            { countrySlug: slug },
            { projection: { _id: 1 } },
          );
          return conflict
            ? { conflict: code, missingCities: [] }
            : { missingCountry: code, missingCities: cityKeys };
        }

        const found = await cities
          .find({ countryId: country._id, citySlug: { $in: keys } })
          .project<{ citySlug: string }>({ _id: 0, citySlug: 1 })
          .toArray();
        const existing = new Set(found.map((city) => city.citySlug));
        return {
          missingCities: keys
            .filter((citySlug) => !existing.has(citySlug))
            .map((citySlug) => `${code}/${citySlug}`),
        };
      }),
    ),
    Promise.all(
      categories.map(async ([name, slug]) => {
        const matches = await categoryCollection
          .find(seedCategoryFilter(name, slug), {
            collation: CATEGORY_NAME_COLLATION,
            projection: { _id: 1 },
          })
          .limit(2)
          .toArray();
        return { slug, matches: matches.length };
      }),
    ),
    Promise.all([
      countries.countDocuments(),
      cities.countDocuments(),
      categoryCollection.countDocuments(),
      db.collection('amenities').countDocuments(),
    ]),
  ]);

  const inserts = {
    countries: countryPlans.flatMap((plan) =>
      plan.missingCountry ? [plan.missingCountry] : [],
    ),
    cities: countryPlans.flatMap((plan) => plan.missingCities),
    categories: categoryPlans
      .filter((plan) => plan.matches === 0)
      .map((plan) => plan.slug),
  };
  const conflicts = {
    countries: countryPlans.flatMap((plan) =>
      plan.conflict ? [plan.conflict] : [],
    ),
    categories: categoryPlans
      .filter((plan) => plan.matches > 1)
      .map((plan) => plan.slug),
  };
  const [countryCount, cityCount, categoryCount, amenityCount] = counts;
  return {
    current: {
      countries: countryCount,
      cities: cityCount,
      categories: categoryCount,
      amenities: amenityCount,
    },
    inserts,
    conflicts,
    projected: {
      countries: countryCount + inserts.countries.length,
      cities: cityCount + inserts.cities.length,
      categories: categoryCount + inserts.categories.length,
      amenities: amenityCount,
    },
  };
}
