import { runRoomCatalogSeed } from '../src/scripts/room-catalog/seed.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { mongo } from 'mongoose';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMediaStorage } from '../src/media/local-media.storage.js';
import { createHash, randomBytes } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelStatus } from '../src/hotel/hotel.enums.js';
import type { HotelRecord } from '../src/hotel/hotel.schema.js';
import { HotelService } from '../src/hotel/hotel.service.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import { MemberService } from '../src/member/member.service.js';
import { PasswordService } from '../src/auth/password.service.js';
import { seedAmenities } from '../src/scripts/amenity-seed.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';
import { loadHotelManifest } from '../src/scripts/hotel-catalog/manifest.js';
import { runHotelMediaUpdate } from '../src/scripts/hotel-catalog/media-update.js';
import { runHotelCatalogSeed } from '../src/scripts/hotel-catalog/seed.js';

describe('verified hotel catalog against isolated MongoDB', () => {
  let server: MongoMemoryReplSet | undefined;
  let client: mongo.MongoClient | undefined;
  let app: INestApplication<App> | undefined;
  let db: mongo.Db;
  let token: string;
  const properties = loadHotelManifest();

  beforeAll(async () => {
    server = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1 },
    });
    const uri = server.getUri();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MONGODB_URI', uri);
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(32).toString('base64'));
    vi.stubEnv('JWT_REFRESH_SECRET', randomBytes(32).toString('base64'));
    client = new mongo.MongoClient(uri);
    db = client.db('BookNest');
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const database = app.get(DatabaseService);
    await database.waitForConnection();
    await Promise.all([seedAmenities(database), seedDestinations(database)]);
    const password = 'fictional-hotel-catalog-passphrase';
    const email = 'hotel-catalog-admin@example.test';
    await seedAdmin(
      app.get(MemberService),
      app.get(PasswordService),
      email,
      password,
      'Catalog Admin',
    );
    const result = await request(app.getHttpServer())
      .post('/graphql')
      .send({
        query:
          'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
        variables: { input: { memberEmail: email, memberPassword: password } },
      });
    expect(result.body.errors).toBeUndefined();
    token = result.body.data.login.accessToken;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    await client?.close();
    await server?.stop();
    vi.unstubAllEnvs();
  });

  it('previews, inserts and recovers all 50 drafts without altering existing records', async () => {
    const hotelCollection = db.collection<HotelRecord>('hotels');
    const clean = await runHotelCatalogSeed(db);
    expect(clean.pendingInserts).toBe(50);
    expect(clean.inserted).toBe(0);
    expect(clean.conflicts).toBe(0);
    expect(clean.referenceCounts).toEqual({
      countries: 11,
      cities: 30,
      categories: 6,
      amenities: 12,
    });
    expect(await db.listCollections({ name: 'hotels' }).hasNext()).toBe(false);
    expect(Object.values(clean.byCountry).map(({ insert }) => insert)).toEqual(
      Array(10).fill(5),
    );

    expect((await runHotelCatalogSeed(db, true)).inserted).toBe(50);
    const rows = await hotelCollection.find().sort({ hotelSlug: 1 }).toArray();
    const countries = await db.collection('countries').find().toArray();
    const cities = await db.collection('cities').find().toArray();
    const categories = await db.collection('categories').find().toArray();
    const amenities = await db.collection('amenities').find().toArray();
    expect(new Set(rows.map(({ hotelSlug }) => hotelSlug)).size).toBe(50);
    for (const row of rows) {
      const property = properties.find(({ slug }) => slug === row.hotelSlug)!;
      expect(row.hotelStatus).toBe(HotelStatus.DRAFT);
      expect(row.hotelName).toBe(property.name);
      expect(row.hotelDescription).toBe(property.text.en.description);
      expect(row.hotelStars ?? undefined).toBe(property.stars);
      expect(
        Object.keys(row.translations ?? {}).sort((a, b) => a.localeCompare(b)),
      ).toEqual(['ja', 'ko', 'ru', 'uz']);
      expect(
        countries.find(({ _id }) => _id.equals(row.countryId))?.countryCode,
      ).toBe(property.country);
      expect(
        cities.find(
          ({ _id, countryId }) =>
            _id.equals(row.cityId) && row.countryId.equals(countryId),
        )?.citySlug,
      ).toBe(property.city);
      expect(
        categories.find(({ _id }) => _id.equals(row.categoryId))?.categorySlug,
      ).toBe(property.category);
      expect(
        amenities
          .filter(({ _id }) => row.hotelAmenities.some((id) => _id.equals(id)))
          .map(({ amenitySlug }) => amenitySlug)
          .sort((a, b) => a.localeCompare(b)),
      ).toEqual([...property.amenities].sort((a, b) => a.localeCompare(b)));
    }

    const edited = rows[0];
    await hotelCollection.updateOne(
      { _id: edited._id },
      {
        $set: {
          hotelName: 'Administrator fixture',
          hotelWebsite: 'https://example.test/administrator-fixture',
          hotelDescription: 'Editor-provided description',
          'translations.ko.description': null,
          updatedAt: new Date('2026-01-01T12:00:00.000Z'),
        },
      },
    );
    const snapshot = () =>
      hotelCollection.find().sort({ hotelSlug: 1 }).toArray();
    const before = await snapshot();
    expect(await runHotelCatalogSeed(db, true)).toMatchObject({
      inserted: 0,
      pendingInserts: 0,
      conflicts: 0,
    });
    expect(await snapshot()).toEqual(before);

    const missing = rows[1];
    await hotelCollection.deleteOne({ _id: missing._id });
    const resumed = await runHotelCatalogSeed(db, true);
    expect(resumed).toMatchObject({
      inserted: 1,
      pendingInserts: 1,
      conflicts: 0,
    });
    expect(await hotelCollection.countDocuments()).toBe(50);
    expect(await hotelCollection.findOne({ _id: edited._id })).toEqual(
      before[0],
    );

    const oldCity = rows[2].cityId;
    await hotelCollection.updateOne(
      { _id: rows[2]._id },
      { $set: { cityId: new mongo.ObjectId() } },
    );
    const conflict = await runHotelCatalogSeed(db, true);
    expect(conflict).toMatchObject({ conflicts: 1, inserted: 0 });
    await hotelCollection.updateOne(
      { _id: rows[2]._id },
      { $set: { cityId: oldCity } },
    );
  }, 30_000);

  it('applies a reviewed media plan idempotently while preserving administrator edits and DRAFT status', async () => {
    const hotels = db.collection<
      Omit<HotelRecord, 'hotelImages'> & {
        hotelImages: Pick<
          HotelRecord['hotelImages'][number],
          'url' | 'alt' | 'sortOrder' | 'isCover'
        >[];
      }
    >('hotels');
    const { slug } = properties[0];
    const row = await hotels.findOne({ hotelSlug: slug });
    expect(row).toBeTruthy();
    const current = {
      url: 'https://media.example.test/admin.jpg',
      alt: 'Administrator description',
      isCover: false,
      sortOrder: 18,
    };
    await hotels.updateOne(
      { hotelSlug: slug },
      {
        $set: { hotelImages: [current], hotelDescription: 'Editor saved text' },
        $inc: { revision: 1 },
      },
    );
    const candidate = {
      hotelKey: slug,
      hotelSlug: slug,
      originalUrl: 'https://photos.example.test/reviewed.jpg',
      originalSha256: '0'.repeat(64),
      sourcePage: 'https://photos.example.test/source/reviewed',
      author: 'Fixture photographer',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      attribution: 'Fixture credit',
      subjectEvidence: 'Fixture identifies this hotel.',
      alt: 'Verified fixture landscape',
      role: 'cover',
      verifiedOn: '2027-01-01',
      width: 1920,
      height: 1080,
      contentType: 'image/jpeg',
      delivery: {
        url: 'https://media.example.test/approved.webp',
        sha256: '1'.repeat(64),
        bytes: 1000,
        width: 1280,
        height: 720,
        contentType: 'image/webp',
      },
    };
    const options = {
      origin: 'https://media.example.test',
      manifest: [candidate],
      probe: vi.fn().mockResolvedValue(true),
    };
    try {
      const before = await hotels.findOne({ hotelSlug: slug });
      const dry = await runHotelMediaUpdate(db, options);
      expect(dry).toMatchObject({
        matched: 50,
        draftCount: 50,
        conflicts: 0,
        pendingUpdates: 1,
        updated: 0,
      });
      expect(dry.plans.find((p) => p.slug === slug)).toMatchObject({
        verifiedCover: true,
        backendReady: true,
      });
      expect(await hotels.findOne({ hotelSlug: slug })).toEqual(before);
      const broken = await runHotelMediaUpdate(db, {
        ...options,
        probe: vi.fn().mockResolvedValue(false),
      });
      expect(broken).toMatchObject({ conflicts: 1, pendingUpdates: 0 });
      await hotels.updateOne(
        { hotelSlug: slug },
        {
          $set: { 'hotelImages.0.alt': 'Newer administrator credit' },
          $inc: { revision: 1 },
        },
      );
      await expect(
        runHotelMediaUpdate(db, {
          ...options,
          apply: true,
          expectedPlan: dry.planHash,
        }),
      ).rejects.toThrow(/reviewed media plan changed/);
      const reviewed = await runHotelMediaUpdate(db, options);
      const applied = await runHotelMediaUpdate(db, {
        ...options,
        apply: true,
        expectedPlan: reviewed.planHash,
      });
      expect(applied.updated).toBe(1);
      const updated = await hotels.findOne({ hotelSlug: slug });
      expect(updated).toMatchObject({
        hotelStatus: HotelStatus.DRAFT,
        hotelDescription: 'Editor saved text',
        hotelImages: [
          { ...current, alt: 'Newer administrator credit' },
          {
            url: candidate.delivery.url,
            alt: candidate.alt,
            isCover: true,
            sortOrder: 19,
          },
        ],
      });
      expect(
        await runHotelMediaUpdate(db, {
          ...options,
          apply: true,
          expectedPlan: reviewed.planHash,
        }),
      ).toMatchObject({ updated: 0, pendingUpdates: 0 });
      expect(await hotels.findOne({ hotelSlug: slug })).toEqual(updated);
      await hotels.updateOne(
        { hotelSlug: properties[1].slug },
        {
          $set: { hotelImages: [{ ...current, url: candidate.delivery.url }] },
        },
      );
      await hotels.updateOne(
        { hotelSlug: slug },
        { $set: { hotelImages: [current] } },
      );
      const wrongHotel = await runHotelMediaUpdate(db, options);
      expect(
        wrongHotel.plans.find((p) => p.slug === slug)?.conflicts,
      ).toContain('Image is already associated with another hotel');
    } finally {
      if (row) await hotels.replaceOne({ _id: row._id }, row);
      await hotels.updateOne(
        { hotelSlug: properties[1].slug },
        { $set: { hotelImages: [] } },
      );
    }
  }, 30_000);

  it('previews and applies verified local paths without replacing existing HTTPS images', async () => {
    const root = await mkdtemp(join(tmpdir(), 'booknest-media-plan-'));
    const storage = new LocalMediaStorage(root, 'http://localhost:7005');
    const property = properties.find(
      ({ slug }) => slug === 'the-savoy-a-fairmont-hotel',
    )!;
    const hotels = db.collection<HotelRecord>('hotels');
    const before = await hotels.findOne({ hotelSlug: property.slug });
    expect(before).toBeTruthy();
    const file = Buffer.from(
      'UklGRj4AAABXRUJQVlA4IDIAAADQAQCdASoDAAIAAUAmJaACdLoB+AADsAD+8JCj/4cp8OU+HKf8OU/9QZ8tD5aH63AAAA==',
      'base64',
    );
    const path = '/uploads/hotels/' + property.slug + '/cover-fixture.webp';
    const expected = {
      bytes: file.length,
      sha256: createHash('sha256').update(file).digest('hex'),
      contentType: 'image/webp',
    };
    const options = {
      storage,
      manifest: [
        {
          hotelKey: property.slug,
          hotelSlug: property.slug,
          originalUrl: 'https://photos.example.test/local-fixture.webp',
          originalSha256: '2'.repeat(64),
          sourcePage: 'https://photos.example.test/source/local-fixture',
          author: 'Fixture author',
          license: 'CC0',
          licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
          attribution: 'Fixture author, CC0',
          subjectEvidence: 'Isolated fixture',
          alt: 'Verified local cover fixture',
          role: 'cover',
          verifiedOn: '2027-01-02',
          width: 3,
          height: 2,
          contentType: 'image/webp',
          delivery: {
            url: path,
            width: 3,
            height: 2,
            bundleFile: property.slug + '/100.webp',
            ...expected,
          },
        },
      ],
    };
    try {
      const missing = await runHotelMediaUpdate(db, options);
      expect(missing).toMatchObject({ conflicts: 1, updated: 0 });
      await storage.store(path, file, expected);
      const dry = await runHotelMediaUpdate(db, options);
      expect(dry).toMatchObject({
        conflicts: 0,
        pendingUpdates: 1,
        updated: 0,
      });
      expect(
        dry.plans.find(({ slug }) => slug === property.slug),
      ).toMatchObject({
        verifiedCover: true,
        backendReady: true,
        proposedImages: [{ url: path, isCover: true }],
      });
      expect(await hotels.findOne({ hotelSlug: property.slug })).toEqual(
        before,
      );
      expect(
        (
          await runHotelMediaUpdate(db, {
            ...options,
            apply: true,
            expectedPlan: dry.planHash,
          })
        ).updated,
      ).toBe(1);
      const result = await request(app!.getHttpServer())
        .post('/graphql')
        .set('Authorization', 'Bearer ' + token)
        .send({
          query:
            'query($id:ID!) { getHotelByAdmin(id:$id) { hotelStatus hotelImages { url isCover } } }',
          variables: { id: before!._id.toHexString() },
        });
      expect(result.body.errors).toBeUndefined();
      expect(result.body.data.getHotelByAdmin).toMatchObject({
        hotelStatus: 'DRAFT',
        hotelImages: [
          { url: before!.hotelImages[0].url, isCover: false },
          { url: 'http://localhost:7005' + path, isCover: true },
        ],
      });
      expect(
        await runHotelMediaUpdate(db, {
          ...options,
          apply: true,
          expectedPlan: dry.planHash,
        }),
      ).toMatchObject({ updated: 0, pendingUpdates: 0, conflicts: 0 });
      await writeFile(
        join(root, 'hotels', property.slug, 'cover-fixture.webp'),
        file.subarray(0, -1),
      );
      expect(await runHotelMediaUpdate(db, options)).toMatchObject({
        conflicts: 1,
        updated: 0,
      });
    } finally {
      if (before) await hotels.replaceOne({ _id: before._id }, before);
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);

  it('applies the reviewed room plan to isolated drafts and preserves inventory and administrator changes on retry', async () => {
    const media = app!.get(LocalMediaStorage);
    const bookings = db.collection('bookings');
    const occupancy = db.collection('roomnightoccupancies');
    const held = { _id: new mongo.ObjectId(), bookingStatus: 'HELD' };
    const occupied = {
      _id: new mongo.ObjectId(),
      stayDate: '2030-01-01',
      bookingId: held._id,
    };
    await bookings.insertOne(held);
    await occupancy.insertOne(occupied);
    const types = db.collection('roomtypes');
    const units = db.collection('rooms');
    const hotels = db.collection('hotels');
    const baseline = await hotels.findOne({ hotelSlug: 'fairmont-tokyo' });
    try {
      const preview = await runRoomCatalogSeed(db, { media });
      expect(preview).toMatchObject({
        pendingRoomTypes: 21,
        pendingPhysicalRooms: 63,
        insertedRoomTypes: 0,
        insertedPhysicalRooms: 0,
        conflicts: 0,
        inventoryBefore: { bookings: 1, occupancy: 1 },
      });
      expect(await types.countDocuments()).toBe(0);
      expect(await units.countDocuments()).toBe(0);
      await expect(
        runRoomCatalogSeed(db, {
          media,
          apply: true,
          expectedPlan: '0'.repeat(64),
        }),
      ).rejects.toThrow(/plan changed/);
      const applied = await runRoomCatalogSeed(db, {
        media,
        apply: true,
        expectedPlan: preview.planHash,
      });
      expect(applied).toMatchObject({
        insertedRoomTypes: 21,
        insertedPhysicalRooms: 63,
      });
      expect(
        await types.countDocuments({
          isDemo: true,
          roomStatus: 'DRAFT',
          roomImages: { $size: 0 },
        }),
      ).toBe(21);
      expect(
        await units.countDocuments({
          isDemo: true,
          roomStatus: 'OUT_OF_SERVICE',
          roomNumber: /^DEMO-/,
        }),
      ).toBe(63);
      expect(
        await hotels.findOne({ hotelSlug: 'fairmont-tokyo' }),
      ).toMatchObject({
        updatedAt: baseline!.updatedAt,
        hotelStatus: 'DRAFT',
        hotelImages: baseline!.hotelImages,
      });
      const record = await types.findOne({
        demoSeedKey: 'fairmont-tokyo/fairmont-king',
      });
      expect(record).toMatchObject({
        roomCurrency: 'JPY',
        roomBasePrice: 48000,
        roomMaxGuests: 4,
      });
      expect(record?.translations).toMatchObject({
        ko: { description: expect.stringContaining('대리석') },
        ja: { description: expect.any(String) },
        uz: { description: expect.any(String) },
        ru: { description: expect.any(String) },
      });
      const unit = await units.findOne({ roomTypeId: record?._id });
      const timestamp = new Date('2026-01-01T00:00:00Z');
      await types.updateOne(
        { _id: record?._id },
        {
          $set: { roomDescription: 'Editor description', updatedAt: timestamp },
        },
      );
      await units.updateOne(
        { _id: unit?._id },
        { $set: { roomNumber: 'DEMO EDITED', updatedAt: timestamp } },
      );
      expect(
        await runRoomCatalogSeed(db, {
          media,
          apply: true,
          expectedPlan: preview.planHash,
        }),
      ).toMatchObject({
        pendingRoomTypes: 0,
        pendingPhysicalRooms: 0,
        insertedRoomTypes: 0,
        insertedPhysicalRooms: 0,
        conflicts: 0,
      });
      expect(await types.findOne({ _id: record?._id })).toMatchObject({
        roomDescription: 'Editor description',
        updatedAt: timestamp,
      });
      expect(await units.findOne({ _id: unit?._id })).toMatchObject({
        roomNumber: 'DEMO EDITED',
        updatedAt: timestamp,
      });
      expect(await bookings.findOne({ _id: held._id })).toEqual(held);
      expect(await occupancy.findOne({ _id: occupied._id })).toEqual(occupied);
      const hotelSearch = await request(app!.getHttpServer())
        .post('/graphql')
        .send({
          query:
            'query { searchHotels(input:{adults:1,hotelName:"Fairmont Tokyo"}) { total } }',
        });
      expect(hotelSearch.body.data.searchHotels.total).toBe(0);
      await units.updateOne(
        { _id: unit?._id },
        { $set: { roomTypeId: new mongo.ObjectId() } },
      );
      expect((await runRoomCatalogSeed(db, { media })).conflicts).toBe(1);
    } finally {
      await bookings.deleteOne({ _id: held._id });
      await occupancy.deleteOne({ _id: occupied._id });
    }
  }, 45_000);

  it('validates image evidence and keeps unclassified and uncovered drafts out of publication', async () => {
    const tampered = structuredClone(properties);
    const licensed = tampered.find(({ images }) => images.length > 0)!;
    expect(licensed).toBeDefined();
    licensed.images[0].url = 'http://example.test/insecure.jpg';
    expect(() => loadHotelManifest(tampered)).toThrow();

    const service = app!.get(HotelService);
    const rows = await db.collection<HotelRecord>('hotels').find().toArray();
    const noStars = rows.find(({ hotelStars }) => hotelStars == null)!;
    const noCover = rows.find(
      ({ hotelStars, hotelImages }) =>
        hotelStars && !hotelImages.some(({ isCover }) => isCover),
    )!;
    await expect(
      service.changeStatus(noStars._id.toHexString(), HotelStatus.ACTIVE),
    ).rejects.toThrow(/star classification/);
    await expect(
      service.changeStatus(noCover._id.toHexString(), HotelStatus.ACTIVE),
    ).rejects.toThrow(/HTTPS or local cover image/);
    expect(
      await db
        .collection('hotels')
        .countDocuments({ hotelStatus: HotelStatus.ACTIVE }),
    ).toBe(0);
  });

  it('finds localized draft descriptions through authenticated search and hides them from public search', async () => {
    const hotel = properties.find(
      ({ country, city }) => country === 'KR' && city === 'busan',
    )!;
    const query = `query($search: String!) {
      getAllHotelsByAdmin(input: { search: $search }) { items { hotelSlug hotelName hotelStars hotelStatus } }
      getHotels(input: { search: $search }) { items { hotelSlug } }
      getSearchSuggestions(input: { search: $search }) { hotels { slug } }
    }`;
    for (const [locale, text] of Object.entries(hotel.text)) {
      const res = await request(app!.getHttpServer())
        .post('/graphql')
        .set('Authorization', `Bearer ${token}`)
        .set('Accept-Language', locale)
        .send({
          query,
          variables: {
            search: Array.from(text.description).slice(0, 32).join(''),
          },
        });
      expect(res.body.errors).toBeUndefined();
      expect(res.body.data.getAllHotelsByAdmin.items).toContainEqual({
        hotelSlug: hotel.slug,
        hotelName: hotel.name,
        hotelStars: hotel.stars ?? null,
        hotelStatus: HotelStatus.DRAFT,
      });
      expect(res.body.data.getHotels.items).toEqual([]);
      expect(res.body.data.getSearchSuggestions.hotels).toEqual([]);
    }
  });
});
