import { createHash } from 'node:crypto';
import { mongo } from 'mongoose';
import { CitySchema } from '../../city/city.schema.js';
import { CatalogStatus } from '../../common/catalog/catalog.dto.js';
import { CountrySchema } from '../../country/country.schema.js';
import { HotelBrandSchema } from '../../hotel-brand/brand.schema.js';
import { HotelStatus } from '../../hotel/hotel.enums.js';
import { HotelSchema } from '../../hotel/hotel.schema.js';
import { planCatalogIndexes } from '../catalog-index-plan.js';
import { russia } from '../destination-data.js';
import {
  citySeedDocument,
  countrySeedDocument,
} from '../destination-documents.js';
import { booknestBrand, booknestBranches } from './booknest-brand.js';

type Options = { apply?: boolean; expectedPlan?: string };

export async function migrateHotelBrandCatalog(
  db: mongo.Db,
  { apply = false, expectedPlan }: Options = {},
) {
  if (apply && !/^[a-f0-9]{64}$/.test(expectedPlan ?? ''))
    throw new Error('Apply requires the reviewed plan hash');
  const brands = db.collection('hotelbrands');
  const countries = db.collection('countries');
  const cities = db.collection('cities');
  const [brandMatches, countryMatches, indexes, baselines] = await Promise.all([
    brands
      .find({
        $or: [{ slug: booknestBrand.slug }, { name: booknestBrand.name }],
      })
      .toArray(),
    countries
      .find({ $or: [{ countryCode: 'RU' }, { countrySlug: 'russia' }] })
      .toArray(),
    Promise.all([
      planCatalogIndexes(db, 'hotelbrands', HotelBrandSchema.indexes()),
      planCatalogIndexes(
        db,
        'hotels',
        HotelSchema.indexes().filter(([keys]) =>
          Object.hasOwn(keys, 'brandId'),
        ),
      ),
      planCatalogIndexes(
        db,
        'countries',
        CountrySchema.indexes().filter(([, options]) => options.unique),
      ),
      planCatalogIndexes(
        db,
        'cities',
        CitySchema.indexes().filter(([, options]) => options.unique),
      ),
    ]),
    atlasCounts(db),
  ]);
  const conflicts = [
    ...indexes.flatMap((row) => row.conflicts),
    ...(await duplicateIndexKeys(db, indexes)),
  ];
  const brand = brandMatches[0];
  if (
    brandMatches.length > 1 ||
    (brand && (brand.slug !== booknestBrand.slug || brand.isFictional !== true))
  )
    conflicts.push('BookNest brand identity is occupied by a different record');
  const country = countryMatches[0];
  if (
    countryMatches.length > 1 ||
    (country &&
      (country.countryCode !== 'RU' ||
        country.countrySlug !== 'russia' ||
        country.countryCurrency !== 'RUB'))
  )
    conflicts.push(
      'Russia country code, slug or currency conflicts with this expansion',
    );
  const city =
    country &&
    (await cities.findOne({ countryId: country._id, citySlug: 'moscow' }));

  // Store a readable symbolic binding in the plan. Allocate the ObjectId inside the transaction.
  const { countryId: _countryId, ...moscow } = citySeedDocument(
    russia,
    0,
    country?._id ?? new mongo.ObjectId(),
  );
  const inserts = {
    hotelbrands: brand ? [] : [booknestBrand],
    countries: country
      ? []
      : [
          {
            ...countrySeedDocument(russia),
            countryStatus: CatalogStatus.ACTIVE,
          },
        ],
    cities: city
      ? []
      : [{ ...moscow, cityStatus: CatalogStatus.ACTIVE, country: 'RU' }],
  };
  const plan = {
    database: db.databaseName,
    inserts,
    updates: [],
    indexes,
    binding: country?._id.toHexString() ?? 'new:RU',
    conflicts,
  };
  const planHash = createHash('sha256')
    .update(JSON.stringify(plan))
    .digest('hex');
  const result = {
    ...plan,
    planHash,
    mode: apply ? 'apply' : 'dry-run',
    baselines,
    expectedDestinations: {
      countries: baselines.countries + inserts.countries.length,
      cities: baselines.cities + inserts.cities.length,
    },
    plannedBranches: booknestBranches.map(({ slug }) => slug),
    inserted: 0,
  };
  if (!apply || conflicts.length) return result;
  const pending = Object.values(inserts).reduce(
    (total, rows) => total + rows.length,
    0,
  );
  if (!pending && indexes.every(({ missing }) => missing.length === 0))
    return result;
  if (planHash !== expectedPlan)
    throw new Error('Reviewed brand catalog plan changed');

  for (const { collection, missing } of indexes) {
    if (missing.length)
      await db.command({
        createIndexes: collection,
        indexes: missing,
        writeConcern: { w: 'majority' },
      });
  }
  if (!pending) return result;
  await db.client.withSession((session) =>
    session.withTransaction(
      async () => {
        const now = new Date();
        const timestamps = { createdAt: now, updatedAt: now };
        if (inserts.hotelbrands.length)
          await brands.insertOne(
            { ...booknestBrand, ...timestamps, revision: 0 },
            { session },
          );
        const countryId = country?._id ?? new mongo.ObjectId();
        if (inserts.countries.length)
          await countries.insertOne(
            { _id: countryId, ...inserts.countries[0], ...timestamps },
            { session },
          );
        if (inserts.cities.length) {
          if (
            !(await countries.findOne(
              {
                _id: countryId,
                countryCode: 'RU',
                countrySlug: 'russia',
                countryCurrency: 'RUB',
              },
              { session },
            ))
          )
            throw new Error('The approved Moscow country binding changed');
          await cities.insertOne(
            {
              ...moscow,
              countryId,
              cityStatus: CatalogStatus.ACTIVE,
              ...timestamps,
            },
            { session },
          );
        }
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    ),
  );
  return { ...result, inserted: pending };
}

async function duplicateIndexKeys(
  db: mongo.Db,
  indexes: Awaited<ReturnType<typeof planCatalogIndexes>>[],
) {
  const duplicates = await Promise.all(
    indexes.flatMap(({ collection, missing }) =>
      missing
        .filter(({ unique }) => unique)
        .map(async ({ key, name, partialFilterExpression }) => {
          const duplicate = await db
            .collection(collection)
            .aggregate([
              ...(partialFilterExpression
                ? [{ $match: partialFilterExpression }]
                : []),
              {
                $group: {
                  _id: Object.fromEntries(
                    Object.keys(key).map((field) => [
                      field.replaceAll('.', '_'),
                      { $ifNull: ['$' + field, null] },
                    ]),
                  ),
                  count: { $sum: 1 },
                },
              },
              { $match: { count: { $gt: 1 } } },
              { $limit: 1 },
            ])
            .next();
          return duplicate
            ? collection + ' has duplicates for unique index ' + name
            : null;
        }),
    ),
  );
  return duplicates.filter((item) => item !== null);
}

async function atlasCounts(db: mongo.Db) {
  const [
    countries,
    cities,
    hotels,
    roomTypes,
    physicalRooms,
    bookings,
    occupancy,
  ] = await Promise.all([
    db.collection('countries').countDocuments(),
    db.collection('cities').countDocuments(),
    db
      .collection('hotels')
      .aggregate<{ hotels: number; drafts: number; images: number }>([
        {
          $group: {
            _id: null,
            hotels: { $sum: 1 },
            drafts: {
              $sum: {
                $cond: [{ $eq: ['$hotelStatus', HotelStatus.DRAFT] }, 1, 0],
              },
            },
            images: { $sum: { $size: { $ifNull: ['$hotelImages', []] } } },
          },
        },
      ])
      .next(),
    db.collection('roomtypes').countDocuments(),
    db.collection('rooms').countDocuments(),
    db.collection('bookings').countDocuments(),
    db.collection('roomnightoccupancies').countDocuments(),
  ]);
  return {
    countries,
    cities,
    hotels: hotels?.hotels ?? 0,
    hotelDrafts: hotels?.drafts ?? 0,
    hotelImages: hotels?.images ?? 0,
    roomTypes,
    physicalRooms,
    bookings,
    occupancy,
  };
}
