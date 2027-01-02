import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { CountrySchema } from '../src/country/country.schema.js';
import { DatabaseService } from '../src/database/database.service.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import { MemberRole } from '../src/member/member.schema.js';
import { MemberService } from '../src/member/member.service.js';
import { localizeCatalogSeeds } from '../src/scripts/catalog-localization.js';
import { previewDestinationSeed } from '../src/scripts/destination-plan.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const password = 'test-only-catalog-password';
const countryInput = {
  countryName: 'Canada',
  countryCode: ' ca ',
  countryCurrency: 'cad',
  countryFeatured: true,
};
const cityInput = {
  cityName: 'Test Harbour',
  cityLatitude: 45.42,
  cityLongitude: -75.69,
  cityTimezone: 'America/Toronto',
  cityFeatured: true,
};
const countryFields =
  '_id countryName countryCode countryCurrency countrySlug countryStatus countryImage';
const cityFields =
  '_id countryId cityName citySlug cityLatitude cityTimezone cityStatus';
const categoryFields =
  '_id categoryName categorySlug categoryOrder categoryStatus categoryImage';
const createCountry = `mutation($input: CreateCountryInput!) { createCountry(input: $input) { ${countryFields} } }`;
const createCity = `mutation($input: CreateCityInput!) { createCity(input: $input) { ${cityFields} } }`;
const createCategory = `mutation($input: CreateCategoryInput!) { createCategory(input: $input) { ${categoryFields} } }`;
const change = (entity: string, action: string, fields: string) =>
  `mutation($id: ID!) { ${action}${entity}(id: $id) { ${fields} } }`;

interface ErrorResponse {
  errors?: Array<{ extensions: { code: string } }>;
}

function expectCode(response: ErrorResponse, code: string) {
  expect(response.errors?.[0]?.extensions.code).toBe(code);
}

describe('Destination and category GraphQL API', () => {
  let mongo: MongoMemoryServer | undefined;
  let app: INestApplication<App> | undefined;
  let admin: string;
  let user: string;
  let manager: string;

  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    token?: string,
  ) {
    const call = request(app!.getHttpServer()).post('/graphql');
    if (token) call.set('Authorization', `Bearer ${token}`);
    return (await call.send({ query, variables })).body;
  }

  async function login(memberEmail: string) {
    const response = await gql(
      'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
      {
        input: { memberEmail, memberPassword: password },
      },
    );
    expect(response.errors).toBeUndefined();
    return response.data.login.accessToken as string;
  }

  async function addCountry(input: Record<string, unknown> = countryInput) {
    const response = await gql(createCountry, { input }, admin);
    expect(response.errors).toBeUndefined();
    return response.data.createCountry._id as string;
  }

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
    await app.get(DatabaseService).waitForConnection();
    await seedDestinations(app.get(DatabaseService));

    const members = app.get(MemberService);
    const passwords = app.get(PasswordService);
    await seedAdmin(
      members,
      passwords,
      'admin@example.test',
      password,
      'Administrator',
    );
    for (const [email, role] of [
      ['user@example.test', MemberRole.USER],
      ['manager@example.test', MemberRole.MANAGER],
    ] as const) {
      await members.create(email, role, await passwords.hash(password), role);
    }
    [admin, user, manager] = await Promise.all([
      login('admin@example.test'),
      login('user@example.test'),
      login('manager@example.test'),
    ]);
  }, 120_000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await mongo?.stop();
      vi.unstubAllEnvs();
    }
  });

  it('seeds 11 countries, 30 cities, and 6 categories, preserving edits on reruns', async () => {
    const database = app!.get(DatabaseService);
    const totals =
      '{ getCountries { total } getCities { total } getCategories { total } }';
    const counts = {
      getCountries: { total: 11 },
      getCities: { total: 30 },
      getCategories: { total: 6 },
    };
    expect((await gql(totals)).data).toEqual(counts);

    const goreme = await gql(
      '{ getCity(countrySlug: "turkiye", citySlug: "goreme") { cityName cityLatitude cityLongitude cityTimezone } }',
    );
    expect(goreme.data.getCity).toEqual({
      cityName: 'Göreme',
      cityLatitude: 38.64284,
      cityLongitude: 34.82885,
      cityTimezone: 'Europe/Istanbul',
    });
    const bySlug =
      '{ getCountry(slug: "uzbekistan") { _id countryImage updatedAt } }';
    const country = (await gql(bySlug)).data.getCountry;
    expect(country.countryImage).toBeNull();
    const edit =
      'mutation($id: ID!) { updateCountry(id: $id, input: { countryDescription: "Editorial update" }) { updatedAt } }';
    const modified = await gql(edit, { id: country._id }, admin);
    expect(modified.errors).toBeUndefined();

    const countryModel = await database.getModel('Country', CountrySchema);
    const db = countryModel.db.db!;
    const snapshot = () =>
      Promise.all(
        ['countries', 'cities', 'categories'].map((name) =>
          db.collection(name).find().sort({ _id: 1 }).toArray(),
        ),
      );
    const before = await snapshot();
    await seedDestinations(database);
    await seedDestinations(database);
    await Promise.all([seedDestinations(database), seedDestinations(database)]);
    expect(await snapshot()).toEqual(before);
    const plan = await previewDestinationSeed(db);
    expect(plan.inserts).toEqual({ countries: [], cities: [], categories: [] });
    expect(plan.conflicts).toEqual({ countries: [], categories: [] });
    expect((await gql(totals)).data).toEqual(counts);
    expect(
      (
        await gql(
          '{ getCountry(slug: "uzbekistan") { countryDescription updatedAt } }',
        )
      ).data.getCountry,
    ).toEqual({
      countryDescription: 'Editorial update',
      updatedAt: modified.data.updateCountry.updatedAt,
    });
  });

  it('previews missing rows and slug conflicts without creating collections or changing data', async () => {
    const database = app!.get(DatabaseService);
    const model = await database.getModel('Country', CountrySchema);
    const empty = model.db.getClient().db('destination_preview');
    const plan = await previewDestinationSeed(empty);
    expect(plan.projected).toEqual({
      countries: 11,
      cities: 30,
      categories: 6,
      amenities: 0,
    });
    expect(plan.inserts.countries).toEqual(
      expect.arrayContaining(['US', 'DE', 'RU']),
    );
    expect(plan.inserts.cities).toEqual(
      expect.arrayContaining(['US/los-angeles', 'DE/munich', 'RU/moscow']),
    );
    expect(await empty.listCollections().toArray()).toEqual([]);

    const row = { countryCode: 'CA', countrySlug: 'united-states' };
    await empty.collection('countries').insertOne(row);
    const conflict = await previewDestinationSeed(empty);
    expect(conflict.conflicts.countries).toEqual(['US']);
    expect(conflict.inserts.cities).not.toContain('US/new-york');
    expect(await empty.collection('countries').find().toArray()).toMatchObject([
      row,
    ]);
    expect(
      (await empty.listCollections().toArray()).map(({ name }) => name),
    ).toEqual(['countries']);
  });

  it('keeps backfills separate and preserves cleared translations and timestamps', async () => {
    const database = app!.get(DatabaseService);
    const model = await database.getModel('Country', CountrySchema);
    const cities = model.db.db!.collection('cities');
    const row = await cities.findOne({ citySlug: 'munich' });
    expect(row).not.toBeNull();
    await cities.updateOne(
      { _id: row!._id },
      {
        $unset: { 'translations.uz.name': '' },
        $set: { 'translations.ko.description': null },
      },
    );
    const edited = await cities.findOne({ _id: row!._id });

    await seedDestinations(database);
    expect(await cities.findOne({ _id: row!._id })).toEqual(edited);
    const preview = await localizeCatalogSeeds(model.db.db!, {
      group: 'destinations',
    });
    expect(preview.cities).toMatchObject({
      pendingFields: 1,
      writtenFields: 0,
    });
    expect(await cities.findOne({ _id: row!._id })).toEqual(edited);

    const applied = await localizeCatalogSeeds(model.db.db!, {
      apply: true,
      group: 'destinations',
    });
    expect(applied.cities).toMatchObject({
      pendingFields: 1,
      writtenFields: 1,
    });
    expect(await cities.findOne({ _id: row!._id })).toMatchObject({
      _id: row!._id,
      updatedAt: row!.updatedAt,
      createdAt: row!.createdAt,
      translations: { uz: { name: 'Myunxen' }, ko: { description: null } },
    });
  });

  it('creates an admin country and rejects duplicate codes, slugs, and invalid metadata', async () => {
    const response = await gql(createCountry, { input: countryInput }, admin);
    expect(response.errors).toBeUndefined();
    expect(response.data.createCountry).toMatchObject({
      countryCode: 'CA',
      countryCurrency: 'CAD',
      countrySlug: 'canada',
      countryStatus: 'ACTIVE',
    });

    for (const input of [
      { ...countryInput, countryName: 'Duplicate code' },
      { ...countryInput, countryName: 'Cánada', countryCode: 'AU' },
    ])
      expectCode(await gql(createCountry, { input }, admin), 'CONFLICT');

    for (const input of [
      { ...countryInput, countryName: 'Bad code', countryCode: 'UK' },
      { ...countryInput, countryName: 'Non-ASCII code', countryCode: 'ß' },
      { ...countryInput, countryName: 'Bad currency', countryCurrency: 'ZZZ' },
      { ...countryInput, countryImage: 'file:///unavailable' },
    ])
      expectCode(await gql(createCountry, { input }, admin), 'BAD_USER_INPUT');
  });

  it('requires a valid country and validates coordinates, timezone, and per-country slug uniqueness', async () => {
    const countryId = await addCountry({
      ...countryInput,
      countryName: 'Portugal',
      countryCode: 'PT',
      countryCurrency: 'EUR',
    });
    const input = { ...cityInput, countryId };
    expect(
      (await gql(createCity, { input }, admin)).data.createCity,
    ).toMatchObject({ countryId, citySlug: 'test-harbour' });
    expectCode(await gql(createCity, { input }, admin), 'CONFLICT');
    const { _id } = (
      await gql(
        '{ getCity(countrySlug: "portugal", citySlug: "test-harbour") { _id } }',
      )
    ).data.getCity;
    const update =
      'mutation($id: ID!, $input: UpdateCityInput!) { updateCity(id: $id, input: $input) { cityName citySlug cityLatitude } }';
    const edited = await gql(
      update,
      { id: _id, input: { cityName: 'New Harbour', cityLatitude: 40 } },
      admin,
    );
    expect(edited.data.updateCity).toEqual({
      cityName: 'New Harbour',
      citySlug: 'test-harbour',
      cityLatitude: 40,
    });
    expectCode(
      await gql(
        update,
        { id: _id, input: { countryId: new Types.ObjectId().toHexString() } },
        admin,
      ),
      'BAD_USER_INPUT',
    );
    const other = await addCountry({
      ...countryInput,
      countryName: 'Spain',
      countryCode: 'ES',
      countryCurrency: 'EUR',
    });
    expect(
      (await gql(createCity, { input: { ...input, countryId: other } }, admin))
        .errors,
    ).toBeUndefined();

    for (const invalid of [
      { countryId: 'not-an-id' },
      { countryId: new Types.ObjectId().toHexString() },
      { cityLatitude: 90.1 },
      { cityLongitude: -180.1 },
      { cityTimezone: 'Mars/Olympus' },
    ])
      expectCode(
        await gql(createCity, { input: { ...input, ...invalid } }, admin),
        'BAD_USER_INPUT',
      );
  });

  it('hides inactive countries and their cities from public lookups and lists', async () => {
    const countryId = await addCountry({
      countryName: 'Netherlands',
      countryCode: 'NL',
      countryCurrency: 'EUR',
      countryStatus: 'INACTIVE',
      countryFeatured: true,
    });
    const created = await gql(
      createCity,
      { input: { ...cityInput, countryId } },
      admin,
    );
    expect(created.errors).toBeUndefined();
    expectCode(
      await gql('{ getCountry(slug: "netherlands") { _id } }'),
      'NOT_FOUND',
    );
    expectCode(
      await gql(
        '{ getCity(countrySlug: "netherlands", citySlug: "test-harbour") { _id } }',
      ),
      'NOT_FOUND',
    );
    const result = await gql(
      'query($id: ID!) { getCities(input: { countryId: $id }) { total } getFeaturedCities(input: { countryId: $id }) { total } }',
      { id: countryId },
    );
    expect(result.data).toEqual({
      getCities: { total: 0 },
      getFeaturedCities: { total: 0 },
    });
    expect(
      (
        await gql(
          '{ getFeaturedCountries(input: { search: "Netherlands" }) { total } }',
        )
      ).data.getFeaturedCountries.total,
    ).toBe(0);
  });

  it('archives a country without mutating cities and restores only independently active cities', async () => {
    const id = await addCountry({
      ...countryInput,
      countryName: 'Ireland',
      countryCode: 'IE',
      countryCurrency: 'EUR',
    });
    const inputs = [
      { ...cityInput, countryId: id },
      {
        ...cityInput,
        cityName: 'Quiet City',
        cityStatus: 'INACTIVE',
        countryId: id,
      },
      { ...cityInput, cityName: 'Archived City', countryId: id },
    ];
    const [active, inactive, archived] = await Promise.all(
      inputs.map((input) => gql(createCity, { input }, admin)),
    );
    expect(active.errors).toBeUndefined();
    expect(inactive.errors).toBeUndefined();
    expect(archived.errors).toBeUndefined();
    const cityId = archived.data.createCity._id;
    expect(
      (await gql(change('City', 'archive', cityFields), { id: cityId }, admin))
        .data.archiveCity.cityStatus,
    ).toBe('ARCHIVED');

    const country = await gql(
      change('Country', 'archive', countryFields),
      { id },
      admin,
    );
    expect(country.data.archiveCountry.countryStatus).toBe('ARCHIVED');
    expectCode(
      await gql('{ getCountry(slug: "ireland") { _id } }'),
      'NOT_FOUND',
    );
    expectCode(
      await gql(
        '{ getCity(countrySlug: "ireland", citySlug: "test-harbour") { _id } }',
      ),
      'NOT_FOUND',
    );
    const list =
      'query($id: ID!) { getCities(input: { countryId: $id }) { total items { citySlug } } }';
    expect((await gql(list, { id })).data.getCities.total).toBe(0);

    const adminList =
      'query($id: ID!) { getAllCitiesByAdmin(input: { countryId: $id, status: INACTIVE }) { total } getAllCountriesByAdmin(input: { status: ARCHIVED }) { total } }';
    expect((await gql(adminList, { id }, admin)).data).toMatchObject({
      getAllCitiesByAdmin: { total: 1 },
      getAllCountriesByAdmin: { total: 1 },
    });
    const restored = await gql(
      change('Country', 'restore', countryFields),
      { id },
      admin,
    );
    expect(restored.data.restoreCountry.countryStatus).toBe('ACTIVE');
    expect((await gql(list, { id })).data.getCities).toEqual({
      total: 1,
      items: [{ citySlug: 'test-harbour' }],
    });
    expect(
      (await gql(change('City', 'restore', cityFields), { id: cityId }, admin))
        .data.restoreCity.cityStatus,
    ).toBe('ACTIVE');
    expect((await gql(list, { id })).data.getCities.total).toBe(2);
  });

  it('manages category ordering, duplicate names, name-only edits, archival and restore', async () => {
    const response = await gql(
      createCategory,
      { input: { categoryName: 'Spa Hotels', categoryOrder: 0 } },
      admin,
    );
    const id = response.data.createCategory._id;
    const listed = await gql(
      '{ getCategories(input: { pageSize: 1 }) { items { categoryName } } }',
    );
    expect(listed.data.getCategories.items).toEqual([
      { categoryName: 'Spa Hotels' },
    ]);
    expectCode(
      await gql(
        createCategory,
        { input: { categoryName: 'SPA HOTELS' } },
        admin,
      ),
      'CONFLICT',
    );

    const update =
      'mutation($id: ID!, $input: UpdateCategoryInput!) { updateCategory(id: $id, input: $input) { categoryName categorySlug categoryStatus categoryOrder } }';
    const renamed = await gql(
      update,
      { id, input: { categoryName: 'Spa Retreats' } },
      admin,
    );
    expect(renamed.data.updateCategory).toEqual({
      categoryName: 'Spa Retreats',
      categorySlug: 'spa-hotels',
      categoryStatus: 'ACTIVE',
      categoryOrder: 0,
    });
    expectCode(
      await gql(
        update,
        { id, input: { categoryName: 'luxury hotels' } },
        admin,
      ),
      'CONFLICT',
    );
    expectCode(
      await gql(update, { id, input: { categoryOrder: null } }, admin),
      'BAD_USER_INPUT',
    );
    expect(
      (await gql(change('Category', 'archive', categoryFields), { id }, admin))
        .data.archiveCategory.categoryStatus,
    ).toBe('ARCHIVED');
    expect(
      (
        await gql(
          '{ getCategories(input: { search: "Spa Retreats" }) { total } }',
        )
      ).data.getCategories.total,
    ).toBe(0);
    expect(
      (await gql(change('Category', 'restore', categoryFields), { id }, admin))
        .data.restoreCategory.categoryStatus,
    ).toBe('ACTIVE');
  });

  it('denies admin operations to unauthenticated visitors, USERs, and MANAGERs', async () => {
    const operations = [
      ['{ getAllCountriesByAdmin { total } }', {}],
      ['{ getAllCitiesByAdmin { total } }', {}],
      ['{ getAllCategoriesByAdmin { total } }', {}],
      [createCountry, { input: countryInput }],
      [
        createCity,
        {
          input: {
            ...cityInput,
            countryId: new Types.ObjectId().toHexString(),
          },
        },
      ],
      [createCategory, { input: { categoryName: 'Unauthorized' } }],
    ] as const;
    for (const [query, vars] of operations) {
      expectCode(await gql(query, vars), 'UNAUTHENTICATED');
      for (const token of [user, manager])
        expectCode(await gql(query, vars, token), 'FORBIDDEN');
    }
  });

  it('paginates results, escapes search, sorts, and filters by featured status', async () => {
    const query =
      'query($input: CountryListInput!) { getCountries(input: $input) { page pageSize total items { countryName } } }';
    const first = (
      await gql(query, {
        input: { search: 'an', page: 1, pageSize: 1, sort: 'NAME_DESC' },
      })
    ).data.getCountries;
    const second = (
      await gql(query, {
        input: { search: 'an', page: 2, pageSize: 1, sort: 'NAME_DESC' },
      })
    ).data.getCountries;
    expect(first.total).toBeGreaterThan(2);
    expect(second.page).toBe(2);
    expect(second.pageSize).toBe(1);
    expect(second.items[0].countryName < first.items[0].countryName).toBe(true);
    expect(
      (await gql(query, { input: { search: '.*' } })).data.getCountries.total,
    ).toBe(0);
    expectCode(await gql(query, { input: { pageSize: 51 } }), 'BAD_USER_INPUT');
    const featured = await gql(
      '{ getFeaturedCountries { items { countryFeatured } } getFeaturedCities { items { cityFeatured } } }',
    );
    expect(featured.data.getFeaturedCountries.items.length).toBeGreaterThan(0);
    expect(featured.data.getFeaturedCities.items.length).toBeGreaterThan(0);
    expect(
      featured.data.getFeaturedCountries.items.every(
        (country: { countryFeatured: boolean }) => country.countryFeatured,
      ),
    ).toBe(true);
    expect(
      featured.data.getFeaturedCities.items.every(
        (city: { cityFeatured: boolean }) => city.cityFeatured,
      ),
    ).toBe(true);
  });
});
