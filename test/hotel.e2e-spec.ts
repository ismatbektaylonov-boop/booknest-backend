import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelSchema } from '../src/hotel/hotel.schema.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import {
  MemberRole,
  MemberSchema,
  MemberStatus,
} from '../src/member/member.schema.js';
import { MemberService } from '../src/member/member.service.js';
import { seedAmenities } from '../src/scripts/amenity-seed.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const secret = 'fictional-fixture-passphrase';
const cover = {
  url: 'https://images.example.test/cover',
  alt: 'Fictional test property',
  sortOrder: 1,
  isCover: true,
};
const detail = {
  url: 'https://images.example.test/detail',
  alt: 'Test gallery alternate view',
  sortOrder: 2,
  isCover: false,
};
const complete = {
  hotelDescription: 'A fictional property for integration tests.',
  hotelAddress: '100 Test Avenue',
  hotelLocation: { type: 'Point', coordinates: [126.9784, 37.566] },
  hotelCheckIn: '15:00',
  hotelCheckOut: '11:00',
  hotelImages: [detail, cover],
  hotelPolicies: { additionalInformation: 'Fictional test policy.' },
  hotelEmail: 'hotel@example.test',
  hotelPhone: '+821012345678',
  hotelWebsite: 'https://hotel.example.test',
};
const hotelFields =
  '_id hotelName hotelSlug hotelStatus hotelTimezone managerId hotelStars hotelAmenities hotelDescription hotelFeatured hotelImages { url isCover }';
const cityQuery = `query($country: String!, $city: String!) {
  getCity(countrySlug: $country, citySlug: $city) { _id countryId }
}`;
const createMutation = `mutation($input: CreateHotelInput!) { createHotel(input: $input) { ${hotelFields} } }`;

describe('Hotel and amenity GraphQL API with isolated MongoDB', () => {
  let mongo: MongoMemoryServer | undefined;
  let app: INestApplication<App> | undefined;
  let database: DatabaseService;
  let admin: string;
  let manager: { id: string; token: string };
  let otherManager: { id: string; token: string };
  let user: { id: string; token: string };
  let blocked: string;
  let destination: { countryId: string; cityId: string; categoryId: string };
  let alternate: { countryId: string; cityId: string };
  let baseAmenity: string;

  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    token?: string,
  ) {
    const call = request(app!.getHttpServer()).post('/graphql');
    if (token) call.set('Authorization', `Bearer ${token}`);
    return (await call.send({ query, variables })).body;
  }

  function expectCode(
    body: { errors?: { extensions?: { code?: string } }[] },
    code: string,
  ) {
    expect(body.errors?.[0]?.extensions?.code).toBe(code);
  }

  async function login(memberEmail: string) {
    const result = await gql(
      'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
      {
        input: { memberEmail, memberPassword: secret },
      },
    );
    expect(result.errors).toBeUndefined();
    return result.data.login.accessToken as string;
  }

  async function create(name: string, fields: Record<string, unknown> = {}) {
    const result = await gql(
      createMutation,
      {
        input: { hotelName: name, hotelStars: 4, ...destination, ...fields },
      },
      admin,
    );
    expect(result.errors).toBeUndefined();
    return result.data.createHotel;
  }

  const action = (operation: string, id: string) =>
    gql(
      `mutation($id: ID!) { ${operation}(id: $id) { ${hotelFields} } }`,
      { id },
      admin,
    );

  async function publish(id: string) {
    const result = await action('publishHotel', id);
    expect(result.errors).toBeUndefined();
    return result.data.publishHotel;
  }

  async function assign(id: string, managerId: string) {
    return gql(
      `mutation($id: ID!, $managerId: ID!) {
      assignHotelManager(id: $id, managerId: $managerId) { _id managerId }
    }`,
      { id, managerId },
      admin,
    );
  }

  async function update(id: string, input: Record<string, unknown>) {
    return gql(
      `mutation($id: ID!, $input: UpdateHotelByAdminInput!) {
      updateHotelByAdmin(id: $id, input: $input) { ${hotelFields} }
    }`,
      { id, input },
      admin,
    );
  }

  async function managerUpdate(
    id: string,
    input: Record<string, unknown>,
    token = manager.token,
  ) {
    return gql(
      `mutation($id: ID!, $input: UpdateMyHotelInput!) {
      updateMyHotel(id: $id, input: $input) { ${hotelFields} }
    }`,
      { id, input },
      token,
    );
  }

  const publicHotel = (slug: string) =>
    gql(
      'query($slug: String!) { getHotel(slug: $slug) { _id hotelAmenities hotelTimezone } }',
      { slug },
    );

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create({ binary: { version: '8.0.18' } });
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MONGODB_URI', mongo.getUri());
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(32).toString('base64'));
    vi.stubEnv('JWT_REFRESH_SECRET', randomBytes(32).toString('base64'));
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    database = app.get(DatabaseService);
    await database.waitForConnection();
    await Promise.all([seedDestinations(database), seedAmenities(database)]);

    const members = app.get(MemberService);
    const passwords = app.get(PasswordService);
    await seedAdmin(
      members,
      passwords,
      'admin@example.test',
      secret,
      'Administrator',
    );
    const hash = await passwords.hash(secret);
    const account = async (label: string, role: MemberRole) => {
      const email = `${label}@example.test`;
      const member = await members.create(email, label, hash, role);
      return { id: member._id, token: await login(email) };
    };
    [admin, manager, otherManager, user] = await Promise.all([
      login('admin@example.test'),
      account('manager', MemberRole.MANAGER),
      account('other-manager', MemberRole.MANAGER),
      account('guest', MemberRole.USER),
    ]);
    const disabled = await members.create(
      'blocked@example.test',
      'Blocked Manager',
      hash,
      MemberRole.MANAGER,
    );
    blocked = disabled._id;
    const memberModel = await database.getModel('Member', MemberSchema);
    await memberModel.updateOne(
      { _id: new Types.ObjectId(blocked) },
      { $set: { memberStatus: MemberStatus.BLOCKED } },
    );

    const seoul = (
      await gql(cityQuery, { country: 'south-korea', city: 'seoul' })
    ).data.getCity;
    const paris = (await gql(cityQuery, { country: 'france', city: 'paris' }))
      .data.getCity;
    const categoryId = (
      await gql(
        '{ getCategories(input: { search: "Luxury Hotels" }) { items { _id } } }',
      )
    ).data.getCategories.items[0]._id;
    destination = { countryId: seoul.countryId, cityId: seoul._id, categoryId };
    alternate = { countryId: paris.countryId, cityId: paris._id };
    baseAmenity = (
      await gql(
        '{ getAmenities(input: {search: "Free Wi-Fi"}) { items { _id } } }',
      )
    ).data.getAmenities.items[0]._id;
  }, 120_000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await mongo?.stop();
      vi.unstubAllEnvs();
    }
  });

  it('creates a private draft with a stable slug and a live city timezone', async () => {
    const hotel = await create('Sample Côte Hotel');
    expect(hotel).toMatchObject({
      hotelStatus: 'DRAFT',
      hotelSlug: 'sample-cote-hotel',
      hotelTimezone: 'Asia/Seoul',
      managerId: null,
    });
    expectCode(await publicHotel(hotel.hotelSlug), 'NOT_FOUND');
    expectCode(
      await gql(
        createMutation,
        {
          input: {
            hotelName: 'Sample Cote Hotel',
            hotelStars: 4,
            ...destination,
          },
        },
        admin,
      ),
      'CONFLICT',
    );
    const renamed = await update(hotel._id, {
      hotelName: 'Renamed Fictional Hotel',
    });
    expect(renamed.data.updateHotelByAdmin).toMatchObject({
      hotelName: 'Renamed Fictional Hotel',
      hotelSlug: hotel.hotelSlug,
    });
    const found = await gql(
      'query($id: ID!) { getHotelByAdmin(id: $id) { hotelName } }',
      { id: hotel._id },
      admin,
    );
    expect(found.data.getHotelByAdmin.hotelName).toBe(
      'Renamed Fictional Hotel',
    );

    const model = await database.getModel('Hotel', HotelSchema);
    expect(
      (await model.collection.indexes()).some(
        (index) => index.key.hotelLocation === '2dsphere',
      ),
    ).toBe(true);
  });

  it('rejects invalid reference, mismatched destination, coordinate, image, and contact inputs', async () => {
    const missing = new Types.ObjectId().toHexString();
    const invalid = [
      { countryId: 'bad-id' },
      { countryId: missing },
      { cityId: missing },
      { categoryId: missing },
      { cityId: alternate.cityId },
      { hotelAmenities: [missing] },
      { hotelAmenities: [baseAmenity, baseAmenity.toUpperCase()] },
      { hotelStars: 6 },
      { hotelLocation: { type: 'Point', coordinates: [37.56, 126.97] } },
      { hotelLocation: { type: 'LineString', coordinates: [126, 37] } },
      { hotelCheckIn: '24:00' },
      { hotelCheckOut: '11:00Z' },
      { hotelEmail: 'not-an-email' },
      { hotelPhone: '123' },
      { hotelWebsite: 'file:///not-allowed' },
      {
        hotelImages: [{ ...cover, url: 'http://images.example.test/insecure' }],
      },
      { hotelImages: [{ ...cover, alt: '' }] },
      { hotelImages: [cover, { ...detail, isCover: true }] },
      {
        hotelImages: Array.from({ length: 21 }, (_, i) => ({
          ...detail,
          url: `https://images.example.test/${i}`,
        })),
      },
    ];
    for (const fields of invalid) {
      expectCode(
        await gql(
          createMutation,
          {
            input: {
              hotelName: 'Invalid Input Fixture',
              hotelStars: 4,
              ...destination,
              ...fields,
            },
          },
          admin,
        ),
        'BAD_USER_INPUT',
      );
    }
    const draft = await create('Move Fixture');
    expectCode(
      await update(draft._id, { cityId: alternate.cityId }),
      'BAD_USER_INPUT',
    );
    const moved = await update(draft._id, alternate);
    expect(moved.data.updateHotelByAdmin.hotelTimezone).toBe('Europe/Paris');
  });

  it('requires publishable details, preserves cover integrity, and restores archived hotels as drafts', async () => {
    const draft = await create('Lifecycle Fixture');
    expectCode(await action('publishHotel', draft._id), 'BAD_USER_INPUT');
    expect(
      (await update(draft._id, { ...complete, hotelImages: [detail] })).errors,
    ).toBeUndefined();
    expectCode(await action('publishHotel', draft._id), 'BAD_USER_INPUT');
    expect(
      (
        await update(draft._id, {
          hotelImages: [detail, cover],
          hotelAmenities: [baseAmenity],
        })
      ).errors,
    ).toBeUndefined();

    const active = await publish(draft._id);
    expect(active.hotelStatus).toBe('ACTIVE');
    expect(
      active.hotelImages.map((image: { url: string }) => image.url),
    ).toEqual([cover.url, detail.url]);
    expectCode(await update(draft._id, { hotelImages: [] }), 'BAD_USER_INPUT');
    expect((await publicHotel(active.hotelSlug)).data.getHotel._id).toBe(
      draft._id,
    );

    expect(
      (await action('deactivateHotel', draft._id)).data.deactivateHotel
        .hotelStatus,
    ).toBe('INACTIVE');
    expectCode(await publicHotel(active.hotelSlug), 'NOT_FOUND');
    expect(
      (await action('archiveHotel', draft._id)).data.archiveHotel.hotelStatus,
    ).toBe('ARCHIVED');
    expectCode(await action('publishHotel', draft._id), 'CONFLICT');
    expectCode(
      await update(draft._id, { hotelName: 'Archived edit' }),
      'CONFLICT',
    );
    expect(
      (await action('restoreHotel', draft._id)).data.restoreHotel.hotelStatus,
    ).toBe('DRAFT');
    expectCode(await publicHotel(active.hotelSlug), 'NOT_FOUND');
    expect((await publish(draft._id)).hotelStatus).toBe('ACTIVE');
  });

  it('cannot publish a draft while another request removes its cover', async () => {
    const draft = await create('Concurrent Publication Fixture', complete);
    const [cleared, published] = await Promise.all([
      update(draft._id, { hotelImages: [] }),
      action('publishHotel', draft._id),
    ]);
    expect(Number(!cleared.errors) + Number(!published.errors)).toBe(1);
    const check = await gql(
      'query($id: ID!) { getHotelByAdmin(id: $id) { hotelStatus hotelImages { isCover } } }',
      { id: draft._id },
      admin,
    );
    const hotel = check.data.getHotelByAdmin;
    if (hotel.hotelStatus === 'ACTIVE') {
      expect(
        hotel.hotelImages.some((image: { isCover: boolean }) => image.isCover),
      ).toBe(true);
    } else {
      expect(hotel.hotelStatus).toBe('DRAFT');
      expect(hotel.hotelImages).toHaveLength(0);
    }
  });

  it('validates manager assignment and scopes private reads and writes to the assigned manager', async () => {
    const owned = await create('Assigned Private Fixture', complete);
    const other = await create('Other Private Fixture');
    for (const invalid of [
      user.id,
      blocked,
      new Types.ObjectId().toHexString(),
    ]) {
      expectCode(await assign(owned._id, invalid), 'BAD_USER_INPUT');
    }
    expect(
      (await assign(owned._id, manager.id)).data.assignHotelManager.managerId,
    ).toBe(manager.id);
    expect(
      (await assign(other._id, otherManager.id)).data.assignHotelManager
        .managerId,
    ).toBe(otherManager.id);
    const query = '{ getMyHotels { total items { _id } } }';
    expect((await gql(query, {}, manager.token)).data.getMyHotels).toEqual({
      total: 1,
      items: [{ _id: owned._id }],
    });
    expectCode(await publicHotel(owned.hotelSlug), 'NOT_FOUND');
    expectCode(
      await managerUpdate(other._id, { hotelDescription: 'Forbidden edit' }),
      'NOT_FOUND',
    );
    expect(
      (
        await managerUpdate(owned._id, {
          hotelDescription: 'Allowed edit',
          hotelAmenities: [baseAmenity],
          hotelImages: [cover],
        })
      ).data.updateMyHotel.hotelDescription,
    ).toBe('Allowed edit');
    for (const field of [
      'managerId',
      'hotelStatus',
      'hotelFeatured',
      'cityId',
      'hotelName',
      'hotelStars',
    ]) {
      expectCode(
        await managerUpdate(owned._id, { [field]: 'invalid' }),
        'BAD_USER_INPUT',
      );
    }
    await publish(owned._id);
    expectCode(
      await managerUpdate(owned._id, { hotelImages: [] }),
      'BAD_USER_INPUT',
    );
    expect(
      (await action('removeHotelManager', owned._id)).data.removeHotelManager
        .managerId,
    ).toBeNull();
    expect((await gql(query, {}, manager.token)).data.getMyHotels.total).toBe(
      0,
    );
    expectCode(
      await managerUpdate(owned._id, { hotelDescription: 'Later edit' }),
      'NOT_FOUND',
    );
  });

  it('hides hotels under inactive or archived references and hides inactive amenities from public results and filters', async () => {
    const category = (
      await gql(
        'mutation { createCategory(input: { categoryName: "Visibility Fixture Category" }) { _id } }',
        {},
        admin,
      )
    ).data.createCategory._id;
    const amenity = (
      await gql(
        'mutation { createAmenity(input: { amenityName: "Visibility Fixture Amenity" }) { _id } }',
        {},
        admin,
      )
    ).data.createAmenity._id;
    const hotel = await create('Visibility Fixture', {
      ...complete,
      ...alternate,
      categoryId: category,
      hotelAmenities: [amenity],
    });
    await publish(hotel._id);
    const catalogAction = (operation: string, id: string) =>
      gql(
        `mutation($id: ID!) { ${operation}(id: $id) { _id } }`,
        { id },
        admin,
      );
    const search = `query($id: ID!) {
      getHotels(input: { amenityIds: [$id], search: "Visibility Fixture" }) { total }
    }`;

    expect((await gql(search, { id: amenity })).data.getHotels.total).toBe(1);
    expect(
      (await catalogAction('archiveAmenity', amenity)).errors,
    ).toBeUndefined();
    expect(
      (await publicHotel(hotel.hotelSlug)).data.getHotel.hotelAmenities,
    ).toEqual([]);
    expect((await gql(search, { id: amenity })).data.getHotels.total).toBe(0);
    const adminHotel = await gql(
      'query($id: ID!) { getHotelByAdmin(id: $id) { hotelAmenities } }',
      { id: hotel._id },
      admin,
    );
    expect(adminHotel.data.getHotelByAdmin.hotelAmenities).toEqual([amenity]);
    const hiddenAmenityDraft = await create('Unavailable Amenity Fixture', {
      ...complete,
      hotelAmenities: [amenity],
    });
    expectCode(
      await action('publishHotel', hiddenAmenityDraft._id),
      'BAD_USER_INPUT',
    );
    expect(
      (await catalogAction('restoreAmenity', amenity)).errors,
    ).toBeUndefined();

    for (const [type, id] of [
      ['Country', alternate.countryId],
      ['City', alternate.cityId],
      ['Category', category],
    ]) {
      expect(
        (await catalogAction(`archive${type}`, id)).errors,
      ).toBeUndefined();
      expectCode(await publicHotel(hotel.hotelSlug), 'NOT_FOUND');
      const page = await gql(
        '{ getHotels(input: { search: "Visibility Fixture" }) { total } }',
      );
      expect(page.data.getHotels.total).toBe(0);
      expect(
        (await catalogAction(`restore${type}`, id)).errors,
      ).toBeUndefined();
      expect((await publicHotel(hotel.hotelSlug)).data.getHotel._id).toBe(
        hotel._id,
      );
    }
    const inactive = await gql(
      'mutation($id: ID!) { updateCategory(id: $id, input: { categoryStatus: INACTIVE }) { _id } }',
      { id: category },
      admin,
    );
    expect(inactive.errors).toBeUndefined();
    expectCode(await publicHotel(hotel.hotelSlug), 'NOT_FOUND');
  });

  it('filters and pages the public catalog by destination, category, amenities, featured and stars', async () => {
    const one = await create('Paging Fixture One', {
      ...complete,
      hotelStars: 3,
    });
    const two = await create('Paging Fixture Two', {
      ...complete,
      hotelStars: 5,
      hotelFeatured: true,
      hotelAmenities: [baseAmenity],
    });
    await Promise.all([publish(one._id), publish(two._id)]);
    const browse =
      'query($input: HotelListInput!) { getHotels(input: $input) { total page pageSize items { _id hotelStars } } }';
    const sorted = await gql(browse, {
      input: {
        search: 'Paging Fixture',
        page: 2,
        pageSize: 1,
        sort: 'STARS_DESC',
      },
    });
    expect(sorted.data.getHotels).toEqual({
      total: 2,
      page: 2,
      pageSize: 1,
      items: [{ _id: one._id, hotelStars: 3 }],
    });
    const byStars = await gql(browse, {
      input: {
        search: 'Paging Fixture',
        stars: 5,
        amenityIds: [baseAmenity],
        featured: true,
        ...destination,
      },
    });
    expect(byStars.data.getHotels.total).toBe(1);
    expect(byStars.data.getHotels.items[0]._id).toBe(two._id);
    expect(
      (await gql(browse, { input: { search: '.*' } })).data.getHotels.total,
    ).toBe(0);
    expectCode(
      await gql(browse, { input: { pageSize: 51 } }),
      'BAD_USER_INPUT',
    );
    const featured = await gql(
      '{ getFeaturedHotels(input: { search: "Paging Fixture" }) { total } }',
    );
    expect(featured.data.getFeaturedHotels.total).toBe(1);
    for (const [suffix, key] of [
      ['Country', 'countryId'],
      ['City', 'cityId'],
      ['Category', 'categoryId'],
    ] as const) {
      const label = `getHotelsBy${suffix}`;
      const body = await gql(
        `query($id: ID!) { ${label}(${key}: $id, input: { search: "Paging Fixture" }) { total } }`,
        { id: destination[key] },
      );
      expect(body.data[label].total).toBe(2);
    }
    const privateFields = await gql(
      '{ getHotel(slug: "paging-fixture-one") { managerId } }',
    );
    expectCode(privateFields, 'GRAPHQL_VALIDATION_FAILED');
  });

  it('manages amenities and preserves seed administrator edits and timestamps', async () => {
    const seedInput =
      '{ getAmenities { total items { _id amenityName amenitySlug amenityOrder updatedAt } } }';
    const baseline = (await gql(seedInput)).data.getAmenities;
    expect(
      baseline.items.filter((item: { amenitySlug: string }) =>
        ['free-wi-fi', 'swimming-pool', 'spa-wellness'].includes(
          item.amenitySlug,
        ),
      ),
    ).toHaveLength(3);
    const id = baseline.items.find(
      (item: { amenitySlug: string }) => item.amenitySlug === 'free-wi-fi',
    )._id;
    const edited = await gql(
      'mutation($id: ID!) { updateAmenity(id: $id, input: { amenityName: "Complimentary Wi-Fi", amenityIcon: "wifi", amenityOrder: 0 }) { updatedAt } }',
      { id },
      admin,
    );
    expect(edited.errors).toBeUndefined();
    await Promise.all([seedAmenities(database), seedAmenities(database)]);
    const after = (await gql(seedInput)).data.getAmenities;
    expect(after.total).toBe(baseline.total);
    expect(after.items[0]).toMatchObject({
      _id: id,
      amenityName: 'Complimentary Wi-Fi',
      updatedAt: edited.data.updateAmenity.updatedAt,
    });
    const amenityMutation =
      'mutation($name: String!) { createAmenity(input: { amenityName: $name }) { _id } }';
    expectCode(
      await gql(amenityMutation, { name: 'COMPLIMENTARY WI-FI' }, admin),
      'CONFLICT',
    );
    expectCode(
      await gql(amenityMutation, { name: 'Free Wi-Fi' }, admin),
      'CONFLICT',
    );
    const adminList = await gql(
      '{ getAllAmenitiesByAdmin(input: {status: ACTIVE, pageSize: 2}) { total items { _id } } }',
      {},
      admin,
    );
    expect(adminList.data.getAllAmenitiesByAdmin.items).toHaveLength(2);
  });

  it('rejects anonymous, USER, and MANAGER access to administrator operations', async () => {
    const operations = [
      ['{ getAllHotelsByAdmin { total } }', {}],
      ['{ getAllAmenitiesByAdmin { total } }', {}],
      [
        'mutation { createAmenity(input: {amenityName: "Forbidden Fixture"}) { _id } }',
        {},
      ],
      [
        createMutation,
        {
          input: {
            hotelName: 'Forbidden Fixture',
            hotelStars: 4,
            ...destination,
          },
        },
      ],
    ] as const;
    for (const [query, vars] of operations) {
      expectCode(await gql(query, vars), 'UNAUTHENTICATED');
      for (const token of [user.token, manager.token])
        expectCode(await gql(query, vars, token), 'FORBIDDEN');
    }
    expectCode(
      await gql('{ getMyHotels { total } }', {}, user.token),
      'FORBIDDEN',
    );
  });
});
