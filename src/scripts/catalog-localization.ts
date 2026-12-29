import type { mongo, Types } from 'mongoose';
import { CATALOG_TEXT, type Translations } from '../i18n/translated-text.js';
import { SUPPORTED_LOCALES } from '../i18n/locale.js';
import { amenities } from './amenity-data.js';
import { categories, destinations } from './destination-data.js';
import {
  amenityText,
  categoryText,
  cityText,
  countryText,
} from './localized-seed-data.js';

type CollectionName = 'countries' | 'cities' | 'categories' | 'amenities';
interface SeedRow extends Record<string, unknown> {
  _id: Types.ObjectId;
  translations?: Translations<'name' | 'description'>;
}
interface SeedDefinition {
  filter: mongo.Filter<SeedRow>;
  prefix: 'country' | 'city' | 'category' | 'amenity';
  canonical: { name: string; description?: string };
  translations: Translations<'name' | 'description'>;
  collation?: mongo.CollationOptions;
}

const insensitive = { locale: 'en', strength: 2 };

function existingObject(value: unknown): boolean {
  return (
    value === undefined ||
    (!!value && typeof value === 'object' && !Array.isArray(value))
  );
}

function namedDefinition(
  prefix: 'category' | 'amenity',
  name: string,
  slug: string,
  translations: SeedDefinition['translations'],
  description?: string,
): SeedDefinition {
  return {
    filter: { $or: [{ [`${prefix}Name`]: name }, { [`${prefix}Slug`]: slug }] },
    prefix,
    canonical: { name, description },
    translations,
    collation: insensitive,
  };
}

function checkedCopy<T extends Record<string, SeedDefinition['translations']>>(
  copies: T,
  key: string,
) {
  const copy = (copies as Record<string, SeedDefinition['translations']>)[key];
  if (!copy) throw new Error('Localization seed is missing an expected entry');
  return copy;
}

async function planCollection(
  db: mongo.Db,
  collectionName: CollectionName,
  definitions: readonly SeedDefinition[],
  apply: boolean,
) {
  const collection = db.collection<SeedRow>(collectionName);
  const summary = {
    expected: definitions.length,
    matched: 0,
    missing: 0,
    conflicts: 0,
    existingFields: 0,
    customizedCanonicalFields: 0,
    invalidTranslationFields: 0,
    pendingFields: 0,
    writtenFields: 0,
  };
  const matches = await Promise.all(
    definitions.map(async (definition) => ({
      definition,
      rows: await collection
        .find(definition.filter, { collation: definition.collation })
        .limit(2)
        .toArray(),
    })),
  );
  const operations: mongo.AnyBulkWriteOperation<SeedRow>[] = [];
  for (const { definition, rows } of matches) {
    if (rows.length !== 1) {
      if (rows.length) summary.conflicts++;
      else summary.missing++;
      continue;
    }
    summary.matched++;
    const row = rows[0];
    for (const locale of SUPPORTED_LOCALES) {
      for (const field of CATALOG_TEXT) {
        const value = definition.translations[locale]?.[field];
        if (!value) continue;
        const canonicalPath = `${definition.prefix}${field === 'name' ? 'Name' : 'Description'}`;
        const expected = definition.canonical[field];
        const translated = row.translations?.[locale];
        if (!existingObject(row.translations) || !existingObject(translated)) {
          summary.invalidTranslationFields++;
          continue;
        }
        if (translated && Object.hasOwn(translated, field)) {
          summary.existingFields++;
          continue;
        }
        if (expected === undefined || row[canonicalPath] !== expected) {
          summary.customizedCanonicalFields++;
          continue;
        }
        summary.pendingFields++;
        const path = `translations.${locale}.${field}`;
        operations.push({
          updateOne: {
            filter: {
              _id: row._id,
              [canonicalPath]: expected,
              [path]: { $exists: false },
              $and: [
                {
                  $or: [
                    { translations: { $exists: false } },
                    { translations: { $type: 'object' } },
                  ],
                },
                {
                  $or: [
                    { [`translations.${locale}`]: { $exists: false } },
                    { [`translations.${locale}`]: { $type: 'object' } },
                  ],
                },
              ],
            },
            update: { $set: { [path]: value.normalize('NFC') } },
          },
        });
      }
    }
  }
  if (apply && operations.length) {
    summary.writtenFields = (
      await collection.bulkWrite(operations, { ordered: false })
    ).modifiedCount;
  }
  return summary;
}

export async function localizeCatalogSeeds(
  db: mongo.Db,
  {
    apply = false,
    group = 'all',
  }: { apply?: boolean; group?: 'destinations' | 'amenities' | 'all' } = {},
) {
  const result: Partial<
    Record<CollectionName, Awaited<ReturnType<typeof planCollection>>>
  > = {};
  if (group !== 'amenities') {
    const countryRows = await db
      .collection<SeedRow>('countries')
      .find(
        { countryCode: { $in: destinations.map((row) => row.code) } },
        { projection: { countryCode: 1 } },
      )
      .toArray();
    const countryIds = new Map<unknown, Types.ObjectId | undefined>();
    for (const row of countryRows) {
      countryIds.set(
        row.countryCode,
        countryIds.has(row.countryCode) ? undefined : row._id,
      );
    }
    const countries: SeedDefinition[] = destinations.map(
      ({ code, name, description }) => ({
        filter: { countryCode: code },
        prefix: 'country',
        canonical: { name, description },
        translations: checkedCopy(countryText, code),
      }),
    );
    const cities: SeedDefinition[] = destinations.flatMap(({ code, cities }) =>
      cities.map(([name, slug, , , description]) => ({
        filter: countryIds.get(code)
          ? { countryId: countryIds.get(code), citySlug: slug }
          : { _id: { $exists: false } },
        prefix: 'city' as const,
        canonical: { name, description },
        translations: checkedCopy(cityText, slug),
      })),
    );
    const categoryDefinitions = categories.map(([name, slug, description]) =>
      namedDefinition(
        'category',
        name,
        slug,
        checkedCopy(categoryText, slug),
        description,
      ),
    );
    [result.countries, result.cities, result.categories] = await Promise.all([
      planCollection(db, 'countries', countries, apply),
      planCollection(db, 'cities', cities, apply),
      planCollection(db, 'categories', categoryDefinitions, apply),
    ]);
  }
  if (group !== 'destinations') {
    result.amenities = await planCollection(
      db,
      'amenities',
      amenities.map(([name, slug]) =>
        namedDefinition('amenity', name, slug, checkedCopy(amenityText, slug)),
      ),
      apply,
    );
  }
  return result;
}
