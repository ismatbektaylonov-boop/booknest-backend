import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { BookingStore } from '../src/booking/booking.store.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelStatus } from '../src/hotel/hotel.enums.js';
import { HotelSchema } from '../src/hotel/hotel.schema.js';
import { MemberRole, MemberSchema } from '../src/member/member.schema.js';
import { RoomTypeSchema } from '../src/room-type/room-type.schema.js';
import { RoomSchema } from '../src/room/room.schema.js';
import { booknestBrand } from '../src/scripts/brand-catalog/booknest-brand.js';
import { migrateHotelBrandCatalog } from '../src/scripts/brand-catalog/migration.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const { status: _status, ...brandInput } = booknestBrand;
const todayPlus = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const checkIn = todayPlus(7);
const checkOut = todayPlus(9);
const hotelFields =
  '_id hotelSlug hotelStatus propertyClassification locationPrecision hotelAddress hotelLocation { coordinates } mapLocation { coordinates } branch { brandId slug flagship displayOrder architecture interior disclosure }';
const branchMutation = `mutation($id: ID!, $input: SetHotelBrandBranchInput!) { setHotelBrandBranch(id: $id, input: $input) { ${hotelFields} } }`;
const brandFields =
  '_id slug name tagline description philosophy isFictional disclosure design { primary accent }';
const searchQuery =
  'query($input: SearchHotelsInput!) { searchHotels(input: $input) { total items { hotel { hotelSlug propertyClassification } distanceKm offers { roomType { isDemo } } } } }';

describe('hotel brands and fictional properties on isolated MongoDB', () => {
  let replica: MongoMemoryReplSet | undefined;
  let app: INestApplication<App> | undefined;
  let database: DatabaseService;
  let hotels: Awaited<ReturnType<typeof hotelModel>>;
  let admin: string;
  let manager: { id: string; token: string };
  let member: string;
  let brandId: string;
  let countryId: Types.ObjectId;
  let cityId: Types.ObjectId;
  let categoryId: Types.ObjectId;
  let seoulId: string;
  let secondHotelId: string;
  let seoulRoom: Types.ObjectId;

  const code = (result: { errors?: { extensions: { code: string } }[] }) =>
    result.errors?.[0]?.extensions.code;

  const hotelModel = () => database.getModel('Hotel', HotelSchema);

  async function gql(
    query: string,
    variables = {},
    token?: string,
    locale = 'en',
  ) {
    const call = request(app!.getHttpServer())
      .post('/graphql')
      .set('Accept-Language', locale);
    if (token) call.set('Authorization', 'Bearer ' + token);
    return (await call.send({ query, variables })).body;
  }

  function changeBrand(status: string) {
    return gql(
      'mutation($id: ID!, $status: BrandStatus!) { changeHotelBrandStatus(id: $id, status: $status) { status } }',
      { id: brandId, status },
      admin,
    );
  }

  function setBranch(
    id: string,
    slug: string,
    flagship: boolean,
    token = admin,
  ) {
    return gql(
      branchMutation,
      {
        id,
        input: {
          brandId,
          slug,
          flagship,
          displayOrder: flagship ? 1 : 2,
          architecture: 'A fictional courtyard concept',
          interior: 'Korean Contemporary Luxury',
          disclosure:
            'Fictional property. City-level concept marker. No real reservations.',
          translations: { ko: { interior: '한국 현대 디자인' } },
        },
      },
      token,
    );
  }

  async function createHotel(name: string) {
    const result = await gql(
      `mutation($input: CreateHotelInput!) { createHotel(input: $input) { ${hotelFields} } }`,
      {
        input: {
          hotelName: name,
          hotelStars: 5,
          countryId,
          cityId,
          categoryId,
          hotelDescription: 'Isolated concept fixture',
          hotelCheckIn: '15:00',
          hotelCheckOut: '11:00',
        },
      },
      admin,
    );
    expect(result.errors).toBeUndefined();
    return result.data.createHotel._id as string;
  }

  async function createActiveOffer(hotelId: string, demo: boolean) {
    const types = await database.getModel('RoomType', RoomTypeSchema);
    const rooms = await database.getModel('Room', RoomSchema);
    const type = await types.create({
      hotelId,
      roomTypeName: demo ? 'Demo Suite' : 'External Suite',
      roomTypeSlug: demo ? 'demo-suite' : 'external-suite',
      roomMaxAdults: 2,
      roomMaxGuests: 2,
      roomMaxChildren: 0,
      roomSize: 24,
      roomBeds: [{ bedType: 'KING', quantity: 1 }],
      roomCurrency: 'KRW',
      roomBasePrice: 120000,
      roomStatus: 'ACTIVE',
      ...(demo && { isDemo: true }),
    });
    await rooms.create({
      hotelId,
      roomTypeId: type._id,
      roomNumber: demo ? 'DEMO-FIXTURE' : 'LEGACY-FIXTURE',
      roomStatus: 'ACTIVE',
      ...(demo && { isDemo: true }),
    });
    return type._id;
  }

  function availability() {
    return gql(
      'query($input: CheckRoomAvailabilityInput!) { checkRoomAvailability(input: $input) { available isDemo } }',
      {
        input: {
          hotelSlug: 'booknest-seoul',
          roomTypeSlug: 'demo-suite',
          adults: 1,
          checkIn,
          checkOut,
        },
      },
    );
  }

  function hold(roomTypeId: Types.ObjectId) {
    return gql(
      'mutation($input: CreateBookingHoldInput!) { createBookingHold(input: $input) { bookingReference isDemo bookingStatus paymentStatus } }',
      {
        input: {
          hotelId: seoulId,
          roomTypeId,
          adults: 1,
          checkIn,
          checkOut,
          idempotencyKey: randomUUID(),
          guestInformation: {
            firstName: 'Test',
            lastName: 'Guest',
            email: 'guest@example.test',
            phone: '+821012345678',
          },
        },
      },
      member,
    );
  }

  beforeAll(async () => {
    replica = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1 },
    });
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MONGODB_URI', replica.getUri());
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(48).toString('base64'));
    vi.stubEnv('JWT_REFRESH_SECRET', randomBytes(48).toString('base64'));
    const { AppModule } = await import('../src/app.module.js');
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    await app.init();
    database = app.get(DatabaseService);
    await database.waitForConnection();
    await seedDestinations(database);
    hotels = await hotelModel();
    const db = hotels.db.db!;
    countryId = (await db
      .collection('countries')
      .findOne({ countryCode: 'KR' }))!._id;
    cityId = (await db
      .collection('cities')
      .findOne({ countryId, citySlug: 'seoul' }))!._id;
    categoryId = (await db
      .collection('categories')
      .findOne({ categorySlug: 'luxury-hotels' }))!._id;
    const members = await database.getModel('Member', MemberSchema);
    const password = 'brand-fixture-test-password';
    const digest = await app.get(PasswordService).hash(password);
    const logins = await Promise.all(
      [MemberRole.ADMIN, MemberRole.MANAGER, MemberRole.USER].map(
        async (memberRole) => {
          const memberEmail = memberRole.toLowerCase() + '@example.test';
          const entry = await members.create({
            memberEmail,
            memberPassword: digest,
            memberNick: memberRole,
            memberRole,
          });
          const response = await gql(
            'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
            { input: { memberEmail, memberPassword: password } },
          );
          expect(response.errors).toBeUndefined();
          return {
            id: entry._id.toHexString(),
            token: response.data.login.accessToken as string,
          };
        },
      ),
    );
    [admin, manager, member] = [logins[0].token, logins[1], logins[2].token];
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await replica?.stop();
    vi.unstubAllEnvs();
  });

  it('provides admin lifecycle, localizes five languages and respects publication', async () => {
    const create = `mutation($input: CreateHotelBrandInput!) { createHotelBrand(input: $input) { ${brandFields} status } }`;
    expect(code(await gql(create, { input: brandInput }))).toBe(
      'UNAUTHENTICATED',
    );
    expect(code(await gql(create, { input: brandInput }, manager.token))).toBe(
      'FORBIDDEN',
    );
    const result = await gql(create, { input: brandInput }, admin);
    expect(result.errors).toBeUndefined();
    brandId = result.data.createHotelBrand._id;
    expect(result.data.createHotelBrand.status).toBe('DRAFT');
    expect(code(await gql(create, { input: brandInput }, admin))).toBe(
      'CONFLICT',
    );
    expect(
      (await gql('{ getHotelBrands { total } }')).data.getHotelBrands.total,
    ).toBe(0);
    const publicBrand = `query($slug: String!) { getHotelBrand(slug: $slug) { ${brandFields} } }`;
    expect(code(await gql(publicBrand, { slug: brandInput.slug }))).toBe(
      'NOT_FOUND',
    );
    expect(
      code(
        await gql(
          'query($id: ID!) { getHotelBrandByAdmin(id: $id) { slug } }',
          { id: brandId },
          manager.token,
        ),
      ),
    ).toBe('FORBIDDEN');
    expect(
      (await changeBrand('ACTIVE')).data.changeHotelBrandStatus.status,
    ).toBe('ACTIVE');
    for (const locale of ['en', 'uz', 'ko', 'ru', 'ja'] as const) {
      const brand = (
        await gql(publicBrand, { slug: brandInput.slug }, undefined, locale)
      ).data.getHotelBrand;
      expect(brand.name).toBe(brandInput.name);
      expect(brand.tagline).toBe(
        locale === 'en'
          ? brandInput.tagline
          : brandInput.translations[locale].tagline,
      );
      expect(brand.disclosure).toBe(
        locale === 'en'
          ? brandInput.disclosure
          : brandInput.translations[locale].disclosure,
      );
    }
  });

  it('keeps branch identity and flagship unique and scopes editorial edits to the assigned manager', async () => {
    seoulId = await createHotel('BookNest Seoul');
    secondHotelId = await createHotel('BookNest Second');
    expect(
      code(await setBranch(seoulId, 'booknest-seoul', true, manager.token)),
    ).toBe('FORBIDDEN');
    const linked = await setBranch(seoulId, 'booknest-seoul', true);
    expect(linked.errors).toBeUndefined();
    expect(linked.data.setHotelBrandBranch).toMatchObject({
      propertyClassification: 'BRAND_DEMO',
      locationPrecision: 'CITY_LEVEL',
      hotelAddress: null,
      hotelLocation: null,
      mapLocation: { coordinates: [126.9784, 37.566] },
      branch: { brandId, slug: 'booknest-seoul', flagship: true },
    });
    expect(code(await setBranch(secondHotelId, 'second', true))).toBe(
      'CONFLICT',
    );
    expect(code(await setBranch(secondHotelId, 'booknest-seoul', false))).toBe(
      'CONFLICT',
    );
    expect(
      (await setBranch(secondHotelId, 'booknest-second', false)).errors,
    ).toBeUndefined();
    expect(code(await setBranch(seoulId, 'changed', true))).toBe('CONFLICT');
    await hotels.findByIdAndUpdate(seoulId, { managerId: manager.id });
    const edit =
      'mutation($id: ID!, $input: UpdateMyHotelInput!) { updateMyHotel(id: $id, input: $input) { experienceSections { kind title description translations { ko { description } } } } }';
    const input = {
      experienceSections: [
        {
          kind: 'OVERVIEW',
          title: 'Concept overview',
          description: 'Canonical copy.',
          translations: { ko: { description: '한국어 설명' } },
        },
      ],
    };
    const updated = await gql(edit, { id: seoulId, input }, manager.token);
    expect(
      updated.data.updateMyHotel.experienceSections[0].translations.ko
        .description,
    ).toBe('한국어 설명');
    expect(
      code(await gql(edit, { id: secondHotelId, input }, manager.token)),
    ).toBe('NOT_FOUND');
    expect(
      (
        await gql(
          edit,
          { id: seoulId, input: { branch: { flagship: false } } },
          manager.token,
        )
      ).errors,
    ).toBeDefined();
    const adminEdit =
      'mutation($id: ID!) { updateHotelByAdmin(id: $id, input: { hotelAddress: "1 Fiction Street" }) { _id } }';
    expect(code(await gql(adminEdit, { id: seoulId }, admin))).toBe(
      'BAD_USER_INPUT',
    );
    const publish = 'mutation($id: ID!) { publishHotel(id: $id) { _id } }';
    expect(code(await gql(publish, { id: seoulId }, manager.token))).toBe(
      'FORBIDDEN',
    );
    expect(code(await gql(publish, { id: seoulId }, admin))).toBe(
      'BAD_USER_INPUT',
    );
    const draftRoom = await gql(
      'mutation($input: CreateRoomTypeInput!) { createRoomType(input: $input) { isDemo } }',
      {
        input: {
          hotelId: seoulId,
          roomTypeName: 'Draft Concept Unit',
          roomSize: 24,
          roomMaxAdults: 2,
          roomMaxChildren: 0,
          roomMaxGuests: 2,
          roomBeds: [{ bedType: 'KING', quantity: 1 }],
          roomBasePrice: 100000,
        },
      },
      admin,
    );
    expect(draftRoom.data.createRoomType.isDemo).toBe(true);
  });

  it('keeps drafts and inactive destinations out of branch, search, availability and booking results', async () => {
    seoulRoom = await createActiveOffer(seoulId, true);
    const flagship = `query($slug: String!) { getFlagshipHotel(brandSlug: $slug) { ${hotelFields} experienceSections { description } } }`;
    const branchList =
      'query($slug: String!) { getBrandHotels(brandSlug: $slug) { total items { hotelSlug } } }';
    const variables = { slug: brandInput.slug };
    expect((await gql(flagship, variables)).data.getFlagshipHotel).toBeNull();
    expect((await gql(branchList, variables)).data.getBrandHotels.total).toBe(
      0,
    );
    expect(
      (await gql(searchQuery, { input: { adults: 1, brandId } })).data
        .searchHotels.total,
    ).toBe(0);
    expect(code(await availability())).toBe('NOT_FOUND');
    expect(code(await hold(seoulRoom))).toBe('NOT_FOUND');

    // The fixture simulates a future approved publication without staging or serving imagery.
    await hotels.findByIdAndUpdate(seoulId, {
      hotelStatus: HotelStatus.ACTIVE,
    });
    await hotels.findByIdAndUpdate(secondHotelId, {
      hotelStatus: HotelStatus.ACTIVE,
    });
    const korean = (await gql(flagship, variables, undefined, 'ko')).data
      .getFlagshipHotel;
    expect(korean).toMatchObject({
      branch: { slug: 'booknest-seoul', interior: '한국 현대 디자인' },
      experienceSections: [{ description: '한국어 설명' }],
    });
    const branches = (await gql(branchList, variables)).data.getBrandHotels;
    expect(
      branches.items.map((row: { hotelSlug: string }) => row.hotelSlug),
    ).toEqual(['booknest-seoul', 'booknest-second']);
    await hotels.db
      .db!.collection('cities')
      .updateOne({ _id: cityId }, { $set: { cityStatus: 'INACTIVE' } });
    try {
      expect((await gql(flagship, variables)).data.getFlagshipHotel).toBeNull();
      expect(code(await availability())).toBe('NOT_FOUND');
      expect(code(await hold(seoulRoom))).toBe('NOT_FOUND');
    } finally {
      await hotels.db
        .db!.collection('cities')
        .updateOne({ _id: cityId }, { $set: { cityStatus: 'ACTIVE' } });
    }
    expect(
      (await changeBrand('INACTIVE')).data.changeHotelBrandStatus.status,
    ).toBe('INACTIVE');
    expect(code(await gql(branchList, variables))).toBe('NOT_FOUND');
    expect(
      (await gql(searchQuery, { input: { adults: 1, brandId } })).data
        .searchHotels.total,
    ).toBe(0);
    expect(code(await availability())).toBe('NOT_FOUND');
    expect(code(await hold(seoulRoom))).toBe('NOT_FOUND');
    expect(
      (await changeBrand('ACTIVE')).data.changeHotelBrandStatus.status,
    ).toBe('ACTIVE');
  });

  it('preserves marketplace search and distance ranking while concept inventory and stays remain demo', async () => {
    const location = { type: 'Point', coordinates: [126.9784, 37.566] };
    const external = await hotels.create({
      hotelName: 'Legacy External',
      hotelSlug: 'legacy-external',
      hotelCatalogKey: 'legacy-external',
      hotelStatus: HotelStatus.ACTIVE,
      hotelStars: 4,
      countryId,
      cityId,
      categoryId,
      hotelLocation: location,
    });
    await createActiveOffer(external._id.toHexString(), false);
    const regularKind = await createActiveOffer(seoulId, false);
    // A historical bad point in storage must never make a concept geo-eligible.
    await hotels.findByIdAndUpdate(seoulId, { hotelLocation: location });
    const legacy = await gql(
      '{ getHotel(slug: "legacy-external") { propertyClassification locationPrecision hotelLocation { coordinates } } }',
    );
    expect(legacy.data.getHotel).toMatchObject({
      propertyClassification: 'EXTERNAL_CATALOG',
      locationPrecision: 'EXACT',
      hotelLocation: { coordinates: location.coordinates },
    });
    const scoped = await gql(searchQuery, {
      input: { adults: 1, propertyClassification: 'BRAND_DEMO', brandId },
    });
    expect(scoped.data.searchHotels).toMatchObject({
      total: 1,
      items: [{ distanceKm: null, offers: [{ roomType: { isDemo: true } }] }],
    });
    const exact = await gql(searchQuery, {
      input: {
        adults: 1,
        geo: { longitude: 126.9784, latitude: 37.566, radiusKm: 4 },
        sort: 'DISTANCE_ASC',
      },
    });
    expect(exact.errors).toBeUndefined();
    expect(exact.data.searchHotels).toMatchObject({
      total: 1,
      items: [{ hotel: { hotelSlug: 'legacy-external' }, distanceKm: 0 }],
    });
    expect((await availability()).data.checkRoomAvailability).toEqual({
      available: true,
      isDemo: true,
    });
    expect(code(await hold(regularKind))).toBe('NOT_FOUND');
    const testHold = (await hold(seoulRoom)).data.createBookingHold;
    expect(testHold).toMatchObject({
      isDemo: true,
      bookingStatus: 'HELD',
      paymentStatus: 'UNPAID',
    });
    const cancelled = await gql(
      'mutation($input: CancelBookingInput!) { cancelBooking(input: $input) { bookingStatus } }',
      {
        input: {
          bookingReference: testHold.bookingReference,
          reason: 'Isolated demo fixture',
        },
      },
      member,
    );
    expect(cancelled.data.cancelBooking.bookingStatus).toBe('CANCELLED');
    expect(
      await (await app!.get(BookingStore).occupancy()).countDocuments(),
    ).toBe(0);
  });

  it('plans a separate idempotent migration and preserves editorial values, timestamps and existing records', async () => {
    const db = hotels.db.getClient().db('isolated_brand_migration');
    const old = {
      _id: new Types.ObjectId(),
      hotelName: 'Existing hotel',
      updatedAt: new Date('2026-01-01'),
    };
    const booking = { _id: new Types.ObjectId(), bookingStatus: 'HELD' };
    await db.collection('hotels').insertOne(old);
    await db.collection('bookings').insertOne(booking);
    const preview = await migrateHotelBrandCatalog(db);
    expect(preview.conflicts).toEqual([]);
    expect(preview.inserts.hotelbrands).toHaveLength(1);
    expect(preview.inserts.countries).toMatchObject([
      { countryCode: 'RU', countryCurrency: 'RUB' },
    ]);
    expect(preview.inserts.cities).toMatchObject([
      {
        citySlug: 'moscow',
        cityLatitude: 55.75204,
        cityLongitude: 37.61781,
        cityTimezone: 'Europe/Moscow',
        country: 'RU',
      },
    ]);
    expect(preview.updates).toEqual([]);
    expect((await migrateHotelBrandCatalog(db)).planHash).toBe(
      preview.planHash,
    );
    expect(await db.listCollections({ name: 'hotelbrands' }).hasNext()).toBe(
      false,
    );
    await expect(
      migrateHotelBrandCatalog(db, {
        apply: true,
        expectedPlan: '0'.repeat(64),
      }),
    ).rejects.toThrow(/plan changed/);
    expect(
      (
        await migrateHotelBrandCatalog(db, {
          apply: true,
          expectedPlan: preview.planHash,
        })
      ).inserted,
    ).toBe(3);
    const countries = db.collection('countries');
    const cities = db.collection('cities');
    const country = (await countries.findOne({ countryCode: 'RU' }))!;
    expect(
      await cities.findOne({ countryId: country._id, citySlug: 'moscow' }),
    ).not.toBeNull();
    const timestamp = new Date('2026-01-01');
    await countries.updateOne(
      { _id: country._id },
      {
        $set: {
          'translations.ru.description': 'Сохранённый текст',
          updatedAt: timestamp,
        },
      },
    );
    const edited = await countries.findOne({ _id: country._id });
    const repeat = await migrateHotelBrandCatalog(db, {
      apply: true,
      expectedPlan: preview.planHash,
    });
    expect(repeat.inserted).toBe(0);
    expect(repeat.indexes.every(({ missing }) => missing.length === 0)).toBe(
      true,
    );
    expect(await countries.findOne({ _id: country._id })).toEqual(edited);
    expect(await db.collection('hotels').find().toArray()).toEqual([old]);
    expect(await db.collection('bookings').find().toArray()).toEqual([booking]);
    const conflict = hotels.db.getClient().db('isolated_brand_conflict');
    await conflict
      .collection('countries')
      .insertOne({ countryCode: 'CA', countrySlug: 'russia' });
    expect((await migrateHotelBrandCatalog(conflict)).conflicts).toContain(
      'Russia country code, slug or currency conflicts with this expansion',
    );
    expect(
      await conflict.listCollections({ name: 'hotelbrands' }).hasNext(),
    ).toBe(false);
    const duplicateBrand = { slug: 'other-brand' };
    await conflict
      .collection('hotelbrands')
      .insertMany([duplicateBrand, { ...duplicateBrand }]);
    const duplicate = await migrateHotelBrandCatalog(conflict);
    expect(duplicate.conflicts).toContain(
      'hotelbrands has duplicates for unique index slug_1',
    );
    expect(await conflict.collection('hotelbrands').countDocuments()).toBe(2);
  });
});
