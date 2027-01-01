import { createHash } from 'node:crypto';
import { mongo } from 'mongoose';
import { CatalogStatus } from '../../common/catalog/catalog.dto.js';
import { HotelStatus } from '../../hotel/hotel.enums.js';
import type { HotelRecord } from '../../hotel/hotel.schema.js';
import { hotelPublicationIssues } from '../../hotel/hotel.validation.js';
import {
  CATALOG_TEXT,
  translationsForInsert,
} from '../../i18n/translated-text.js';
import type { LocalMediaStorage } from '../../media/local-media.storage.js';
import { RoomTypeStatus } from '../../room-type/room-type.enums.js';
import type { RoomTypeRecord } from '../../room-type/room-type.schema.js';
import { RoomStatus } from '../../room/room.enums.js';
import { loadHotelManifest } from '../hotel-catalog/manifest.js';
import { roomCatalogIndexes } from './indexes.js';
import {
  demoCapacity,
  demoRoomNumber,
  loadRoomManifest,
  type ResearchedRoom,
} from './manifest.js';

type Ref = { _id: mongo.ObjectId };
type ExistingType = Ref & {
  hotelId: mongo.ObjectId;
  roomTypeSlug: string;
  demoSeedKey?: string;
  isDemo?: boolean;
  roomStatus: RoomTypeStatus;
};
type ExistingUnit = Ref & {
  hotelId: mongo.ObjectId;
  roomTypeId: mongo.ObjectId;
  roomNumber: string;
  demoSeedKey?: string;
  isDemo?: boolean;
};
type RoomInsert = Omit<
  RoomTypeRecord,
  '_id' | 'hotelId' | 'createdAt' | 'updatedAt' | 'roomBeds' | 'roomImages'
> & {
  demoSeedKey: string;
  isDemo: true;
  roomBeds: ResearchedRoom['beds'];
  roomImages: Pick<
    RoomTypeRecord['roomImages'][number],
    'url' | 'alt' | 'isCover' | 'sortOrder'
  >[];
};
type PendingWrite = {
  hotelId: mongo.ObjectId;
  hotelKey: string;
  revision: number;
  existingTypeId: mongo.ObjectId | null;
  roomDocument: RoomInsert;
  photos: ResearchedRoom['photos'];
  additions: { number: string; key: string }[];
};
type SeedOptions = {
  manifest?: unknown;
  media: LocalMediaStorage;
  apply?: boolean;
  expectedPlan?: string;
};

export async function runRoomCatalogSeed(db: mongo.Db, options: SeedOptions) {
  if (options.apply && !/^[a-f0-9]{64}$/.test(options.expectedPlan ?? '')) {
    throw new Error('Apply requires the reviewed plan hash');
  }
  const rows = loadRoomManifest(options.manifest);
  const hotelCatalog = loadHotelManifest();
  const hotels = db.collection<HotelRecord>('hotels');
  const types = db.collection<ExistingType>('roomtypes');
  const units = db.collection<ExistingUnit>('rooms');
  const selected = [...new Set(rows.map(({ hotel }) => hotel))];
  const records = await hotels
    .find({
      $or: [
        { hotelCatalogKey: { $in: selected } },
        { hotelSlug: { $in: selected } },
      ],
    })
    .toArray();
  const parentIds = records.map(({ _id }) => _id);
  const [
    countries,
    cities,
    categories,
    amenities,
    managers,
    existingTypes,
    existingUnits,
    ddl,
    bookings,
    occupancy,
  ] = await Promise.all([
    db
      .collection<
        Ref & {
          countryCode: string;
          countryCurrency: string;
          countryStatus: CatalogStatus;
        }
      >('countries')
      .find()
      .toArray(),
    db
      .collection<
        Ref & {
          countryId: mongo.ObjectId;
          citySlug: string;
          cityStatus: CatalogStatus;
        }
      >('cities')
      .find()
      .toArray(),
    db
      .collection<Ref & { categoryStatus: CatalogStatus }>('categories')
      .find()
      .toArray(),
    db
      .collection<Ref & { amenitySlug: string; amenityStatus: CatalogStatus }>(
        'amenities',
      )
      .find()
      .toArray(),
    db
      .collection<Ref>('members')
      .find({ memberRole: 'MANAGER', memberStatus: 'ACTIVE' })
      .project<Ref>({ _id: 1 })
      .toArray(),
    types.find({ hotelId: { $in: parentIds } }).toArray(),
    units.find({ hotelId: { $in: parentIds } }).toArray(),
    roomCatalogIndexes(db),
    db.collection('bookings').countDocuments(),
    db.collection('roomnightoccupancies').countDocuments(),
  ]);

  const plans = [];
  const writes: PendingWrite[] = [];
  for (const row of rows) {
    const key = row.hotel + '/' + row.slug;
    const listing = hotelCatalog.find(({ slug }) => slug === row.hotel)!;
    const matching = records.filter(
      (item) =>
        item.hotelCatalogKey === row.hotel || item.hotelSlug === row.hotel,
    );
    const hotel = matching[0];
    const conflicts: string[] = [];
    const blockers: string[] = [];
    const country = countries.find(
      ({ countryCode }) => countryCode === listing.country,
    );
    const city = cities.find(
      (item) =>
        item.citySlug === listing.city && item.countryId.equals(country?._id),
    );
    const namedAmenities = row.amenities.flatMap((slug) =>
      amenities.filter(({ amenitySlug }) => amenitySlug === slug),
    );
    if (
      matching.length !== 1 ||
      hotel.hotelSlug !== row.hotel ||
      hotel.hotelCatalogKey !== row.hotel ||
      !hotel.countryId.equals(country?._id) ||
      !hotel.cityId.equals(city?._id)
    ) {
      conflicts.push(
        'Parent hotel identity, country, or city does not match the catalog',
      );
    } else if (hotel.hotelStatus !== HotelStatus.DRAFT) {
      conflicts.push('Parent hotel is outside DRAFT status');
    } else {
      if (
        hotelPublicationIssues(hotel).length ||
        country?.countryStatus !== CatalogStatus.ACTIVE ||
        city?.cityStatus !== CatalogStatus.ACTIVE ||
        !categories.some(
          ({ _id, categoryStatus }) =>
            _id.equals(hotel.categoryId) &&
            categoryStatus === CatalogStatus.ACTIVE,
        ) ||
        hotel.hotelAmenities.some(
          (id) =>
            !amenities.some(
              ({ _id, amenityStatus }) =>
                _id.equals(id) && amenityStatus === CatalogStatus.ACTIVE,
            ),
        ) ||
        (hotel.managerId &&
          !managers.some(({ _id }) => _id.equals(hotel.managerId)))
      ) {
        blockers.push('Parent hotel publication checks fail');
      }
    }
    if (row.currency !== country?.countryCurrency)
      conflicts.push('Demo currency does not match the country currency');
    if (
      namedAmenities.length !== row.amenities.length ||
      namedAmenities.some(
        ({ amenityStatus }) => amenityStatus !== CatalogStatus.ACTIVE,
      )
    )
      conflicts.push('Missing or inactive room amenity');
    for (const image of row.photos) {
      if (!(await options.media.verify(image.url, image)))
        conflicts.push('Room image missing or checksum differs');
    }
    if (!row.photos.some(({ isCover }) => isCover))
      blockers.push('Authorized room-specific cover missing');
    blockers.push(
      'Parent hotel remains DRAFT',
      'Synthetic inventory begins OUT_OF_SERVICE',
    );

    const roomTypes = existingTypes.filter(
      (type) =>
        hotel?._id.equals(type.hotelId) &&
        (type.roomTypeSlug === row.slug || type.demoSeedKey === key),
    );
    const existing = roomTypes[0];
    if (
      roomTypes.length > 1 ||
      (existing &&
        (existing.roomTypeSlug !== row.slug ||
          existing.demoSeedKey !== key ||
          existing.isDemo !== true ||
          existing.roomStatus !== RoomTypeStatus.DRAFT))
    ) {
      conflicts.push(
        'Room type identifier is occupied by a different or non-draft record',
      );
    }
    const roomPlans = [];
    for (const slot of [1, 2, 3]) {
      const keyForSlot = key + '/' + slot;
      const number = demoRoomNumber(row.hotel, row.slug, slot);
      const matches = existingUnits.filter(
        (unit) =>
          hotel?._id.equals(unit.hotelId) &&
          (unit.demoSeedKey === keyForSlot ||
            unit.roomNumber.normalize('NFKC').trim().toUpperCase() === number),
      );
      const present = matches[0];
      if (
        matches.length > 1 ||
        (present &&
          (present.demoSeedKey !== keyForSlot ||
            !existing ||
            !present.roomTypeId.equals(existing._id) ||
            present.isDemo !== true))
      ) {
        conflicts.push(
          'Synthetic room identifier collides with existing inventory',
        );
      }
      roomPlans.push({
        number: present?.roomNumber ?? number,
        key: keyForSlot,
        action: present ? 'preserve' : 'insert',
      });
    }
    const capacity = demoCapacity(row.occupancy);
    const roomDocument: RoomInsert = {
      demoSeedKey: key,
      isDemo: true,
      roomTypeSlug: row.slug,
      roomTypeName: row.name,
      roomDescription: row.descriptions.en,
      translations: translationsForInsert(
        Object.fromEntries(
          Object.entries(row.descriptions)
            .filter(([locale]) => locale !== 'en')
            .map(([locale, description]) => [locale, { description }]),
        ),
        CATALOG_TEXT,
      ),
      roomSize: row.size,
      ...capacity,
      roomBeds: row.beds,
      roomBasePrice: row.demoPrice,
      roomCurrency: row.currency,
      roomAmenities: namedAmenities.map(({ _id }) => _id),
      roomImages: row.photos.map(({ url, alt, isCover }, sortOrder) => ({
        url,
        alt,
        isCover,
        sortOrder,
      })),
      roomStatus: RoomTypeStatus.DRAFT,
    };
    const additions = roomPlans.filter(({ action }) => action === 'insert');
    if (hotel && !conflicts.length && (!existing || additions.length)) {
      writes.push({
        hotelId: hotel._id,
        hotelKey: row.hotel,
        revision: hotel.revision,
        existingTypeId: existing?._id ?? null,
        roomDocument,
        photos: row.photos,
        additions,
      });
    }
    plans.push({
      hotel: row.hotel,
      room: row.slug,
      action: conflicts.length ? 'conflict' : existing ? 'preserve' : 'insert',
      readiness: blockers,
      conflicts,
      capacity,
      price: row.demoPrice,
      currency: row.currency,
      rooms: roomPlans,
    });
  }

  const planHash = createHash('sha256')
    .update(
      JSON.stringify({
        database: db.databaseName,
        indexes: ddl.indexes,
        writes,
      }),
    )
    .digest('hex');
  const summary = {
    mode: options.apply ? 'apply' : 'dry-run',
    database: db.databaseName,
    planHash,
    inventoryBefore: { bookings, occupancy },
    plan: plans,
    indexes: ddl.indexes,
    indexConflicts: ddl.conflicts,
    conflicts:
      ddl.conflicts.length +
      plans.filter(({ conflicts }) => conflicts.length).length,
    pendingRoomTypes: writes.filter((write) => !write.existingTypeId).length,
    pendingPhysicalRooms: writes.reduce(
      (sum, write) => sum + write.additions.length,
      0,
    ),
    insertedRoomTypes: 0,
    insertedPhysicalRooms: 0,
  };
  if (!options.apply || summary.conflicts || !writes.length) return summary;
  if (planHash !== options.expectedPlan)
    throw new Error('Reviewed room seed plan changed');

  for (const { collection, missing } of ddl.indexes) {
    if (missing.length)
      await db.command({
        createIndexes: collection,
        indexes: missing,
        writeConcern: { w: 'majority' },
      });
  }
  await db.client.withSession(async (session) => {
    await session.withTransaction(
      async () => {
        const guarded = new Set<string>();
        for (const write of writes) {
          const id = write.hotelId.toHexString();
          if (!guarded.has(id)) {
            const result = await hotels.updateOne(
              {
                _id: write.hotelId,
                hotelSlug: write.hotelKey,
                hotelCatalogKey: write.hotelKey,
                hotelStatus: HotelStatus.DRAFT,
                revision: write.revision,
              },
              { $inc: { revision: 1 } },
              { session },
            );
            if (result.modifiedCount !== 1)
              throw new Error('Catalog hotel changed during the seed');
            guarded.add(id);
          }
          // The shared hotel revision serializes these inserts against live inventory management.
          const now = new Date();
          const roomTypeId = write.existingTypeId ?? new mongo.ObjectId();
          if (!write.existingTypeId) {
            const prepared = {
              ...write.roomDocument,
              _id: roomTypeId,
              hotelId: write.hotelId,
              createdAt: now,
              updatedAt: now,
            };
            await types.insertOne(prepared, { session });
          } else if (
            !(await types.findOne(
              {
                _id: roomTypeId,
                hotelId: write.hotelId,
                demoSeedKey: write.roomDocument.demoSeedKey,
                isDemo: true,
                roomStatus: RoomTypeStatus.DRAFT,
              },
              { session, projection: { _id: 1 } },
            ))
          )
            throw new Error('Reviewed room type changed during the seed');
          if (write.additions.length)
            await units.insertMany(
              write.additions.map((item) => ({
                _id: new mongo.ObjectId(),
                hotelId: write.hotelId,
                roomTypeId,
                demoSeedKey: item.key,
                roomNumber: item.number,
                isDemo: true,
                roomStatus: RoomStatus.OUT_OF_SERVICE,
                createdAt: now,
                updatedAt: now,
              })),
              { session },
            );
        }
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  });
  return {
    ...summary,
    insertedRoomTypes: summary.pendingRoomTypes,
    insertedPhysicalRooms: summary.pendingPhysicalRooms,
  };
}
