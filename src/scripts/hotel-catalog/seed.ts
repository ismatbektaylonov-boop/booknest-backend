import { model, type mongo, type Types } from 'mongoose';
import { CatalogStatus } from '../../common/catalog/catalog.dto.js';
import { duplicateKey, makeSlug } from '../../common/catalog/catalog.js';
import { HotelStatus } from '../../hotel/hotel.enums.js';
import { HotelSchema, type HotelRecord } from '../../hotel/hotel.schema.js';
import { hotelPublicationIssues } from '../../hotel/hotel.validation.js';
import {
  HOTEL_TEXT,
  translationsForInsert,
} from '../../i18n/translated-text.js';
import { loadHotelManifest, type VerifiedHotel } from './manifest.js';

const Draft = model('CatalogSeedHotelDraft', HotelSchema);
type Reference = { _id: Types.ObjectId };
type Country = Reference & {
  countryCode: string;
  countryStatus: CatalogStatus;
};
type City = Reference & {
  countryId: Types.ObjectId;
  citySlug: string;
  cityStatus: CatalogStatus;
};
type Category = Reference & {
  categorySlug: string;
  categoryStatus: CatalogStatus;
};
type Amenity = Reference & {
  amenitySlug: string;
  amenityStatus: CatalogStatus;
};
type Identity = Pick<
  HotelRecord,
  | 'hotelSlug'
  | 'hotelName'
  | 'hotelWebsite'
  | 'countryId'
  | 'cityId'
  | 'categoryId'
  | 'hotelCatalogKey'
>;

function siteKey(value?: string | null) {
  return value?.replace(/[?#].*$/, '').replace(/\/$/, '');
}

function matchesDraft(existing: Identity, expected: Identity) {
  return (
    existing.countryId.equals(expected.countryId) &&
    existing.cityId.equals(expected.cityId) &&
    existing.categoryId.equals(expected.categoryId) &&
    (existing.hotelCatalogKey === expected.hotelCatalogKey ||
      existing.hotelName === expected.hotelName ||
      siteKey(existing.hotelWebsite) === siteKey(expected.hotelWebsite))
  );
}

function draftFor(
  hotel: VerifiedHotel,
  country: Country,
  city: City,
  category: Category,
  amenities: Amenity[],
) {
  const { en, ...localized } = hotel.text;
  return new Draft({
    hotelCatalogKey: hotel.slug,
    hotelName: hotel.name,
    hotelSlug: hotel.slug,
    hotelDescription: en.description,
    hotelStatus: HotelStatus.DRAFT,
    hotelStars: hotel.stars,
    countryId: country._id,
    cityId: city._id,
    categoryId: category._id,
    hotelAddress: hotel.address,
    hotelLocation: { type: 'Point', coordinates: hotel.coordinates },
    hotelWebsite: hotel.website,
    hotelCheckIn: hotel.checkIn,
    hotelCheckOut: hotel.checkOut,
    hotelPolicies: en.policies,
    hotelAmenities: amenities.map(({ _id }) => _id),
    hotelImages: hotel.images.map(({ url, alt, sortOrder, isCover }) => ({
      url,
      alt,
      sortOrder,
      isCover,
    })),
    translations: translationsForInsert(
      Object.fromEntries(
        Object.entries(localized).map(([locale, text]) => [
          locale,
          { description: text.description, ...text.policies },
        ]),
      ),
      HOTEL_TEXT,
    ),
    revision: 0,
  });
}

export async function runHotelCatalogSeed(db: mongo.Db, apply = false) {
  const manifest = loadHotelManifest();
  const hotels = db.collection<HotelRecord>('hotels');
  const [
    countries,
    cities,
    categories,
    amenities,
    existing,
    total,
    hotelCollection,
  ] = await Promise.all([
    db.collection<Country>('countries').find().toArray(),
    db.collection<City>('cities').find().toArray(),
    db.collection<Category>('categories').find().toArray(),
    db.collection<Amenity>('amenities').find().toArray(),
    hotels
      .find()
      .project<Identity>({
        hotelSlug: 1,
        hotelName: 1,
        hotelWebsite: 1,
        countryId: 1,
        cityId: 1,
        categoryId: 1,
        hotelCatalogKey: 1,
      })
      .toArray(),
    hotels.countDocuments(),
    db.listCollections({ name: 'hotels' }, { nameOnly: true }).hasNext(),
  ]);
  const uniqueSlugIndex =
    hotelCollection &&
    (await hotels.listIndexes().toArray()).some(
      (index) =>
        index.unique &&
        !index.sparse &&
        !index.partialFilterExpression &&
        Object.keys(index.key).length === 1 &&
        index.key.hotelSlug === 1 &&
        !index.collation,
    );
  const byCountry = Object.fromEntries(
    manifest.map(({ country }) => [
      country,
      { candidates: 0, insert: 0, existing: 0, conflicts: 0, ready: 0 },
    ]),
  );
  const plans = [];
  const inserts: HotelRecord[] = [];

  for (const hotel of manifest) {
    const counts = byCountry[hotel.country];
    counts.candidates++;
    const blockers: string[] = [];
    const destination = countries.find(
      ({ countryCode }) => countryCode === hotel.country,
    );
    const city = cities.find(
      (row) =>
        row.citySlug === hotel.city && row.countryId.equals(destination?._id),
    );
    const category = categories.find(
      ({ categorySlug }) => categorySlug === hotel.category,
    );
    const matchedAmenities = amenities.filter(({ amenitySlug }) =>
      hotel.amenities.includes(amenitySlug),
    );
    const target = {
      country: hotel.country,
      city: hotel.city,
      slug: hotel.slug,
    };
    if (
      !destination ||
      !city ||
      !category ||
      matchedAmenities.length !== hotel.amenities.length
    ) {
      counts.conflicts++;
      plans.push({
        ...target,
        action: 'conflict',
        reason: 'Country, city, category or amenity reference is missing',
        blockers,
      });
      continue;
    }

    const draft = draftFor(
      hotel,
      destination,
      city,
      category,
      matchedAmenities,
    );
    await draft.validate();
    const document = draft.toObject() as HotelRecord;
    blockers.push(...hotelPublicationIssues(document));
    if (
      destination.countryStatus !== CatalogStatus.ACTIVE ||
      city.cityStatus !== CatalogStatus.ACTIVE ||
      category.categoryStatus !== CatalogStatus.ACTIVE ||
      matchedAmenities.some(
        ({ amenityStatus }) => amenityStatus !== CatalogStatus.ACTIVE,
      )
    ) {
      blockers.push(
        'Publication requires active destinations, category and amenities',
      );
    }
    const sameSlug = existing.filter((row) => row.hotelSlug === hotel.slug);
    const alternate = existing.find(
      (row) =>
        row.hotelSlug !== hotel.slug &&
        (row.hotelCatalogKey === hotel.slug ||
          siteKey(row.hotelWebsite) === siteKey(hotel.website) ||
          (row.cityId.equals(city._id) &&
            makeSlug(row.hotelName) === makeSlug(hotel.name))),
    );
    if (
      alternate ||
      sameSlug.length > 1 ||
      (sameSlug.length === 1 && !matchesDraft(sameSlug[0], document))
    ) {
      counts.conflicts++;
      plans.push({
        ...target,
        action: 'conflict',
        reason: alternate
          ? 'Property already uses another slug'
          : 'Hotel slug belongs to another property or relationship',
        blockers,
      });
      continue;
    }

    if (!blockers.length) counts.ready++;
    if (sameSlug.length) {
      counts.existing++;
      plans.push({ ...target, action: 'preserve', blockers });
    } else {
      counts.insert++;
      plans.push({ ...target, action: 'insert', blockers });
      inserts.push(document);
    }
  }

  const summary = {
    mode: apply ? 'apply' : 'dry-run',
    database: db.databaseName,
    referenceCounts: {
      countries: countries.length,
      cities: cities.length,
      categories: categories.length,
      amenities: amenities.length,
    },
    currentHotelCount: total,
    candidateCount: manifest.length,
    pendingInserts: inserts.length,
    conflicts: plans.filter(({ action }) => action === 'conflict').length,
    uniqueSlugIndex,
    byCountry,
    plans,
    inserted: 0,
  };

  if (!apply || summary.conflicts || !inserts.length) return summary;
  if (!uniqueSlugIndex)
    await hotels.createIndex({ hotelSlug: 1 }, { unique: true });

  for (const document of inserts) {
    const now = new Date();
    try {
      await hotels.insertOne({ ...document, createdAt: now, updatedAt: now });
      summary.inserted++;
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const existing = await hotels.findOne({ hotelSlug: document.hotelSlug });
      if (!existing || !matchesDraft(existing, document)) throw error;
    }
  }
  return summary;
}
