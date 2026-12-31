import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import { MemberRole } from '../src/member/member.schema.js';
import { MemberService } from '../src/member/member.service.js';
import { seedAmenities } from '../src/scripts/amenity-seed.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const password = 'fictional-i18n-test-passphrase';
const cover = {
  url: 'https://images.example.test/i18n-fixture',
  alt: 'Localized test fixture',
  isCover: true,
  sortOrder: 1,
};
const countryQuery =
  '{ getCountry(slug: "canada") { _id countryName countryDescription countrySlug countryCode countryCurrency } }';
const hotelPolicySelection = 'hotelPolicies { cancellationPolicy petPolicy }';
const hotelQuery = `{ getHotel(slug: "fixture-hotel") { _id hotelName hotelDescription hotelSlug ${hotelPolicySelection} } }`;

interface CallOptions {
  variables?: Record<string, unknown>;
  token?: string;
  language?: string;
}

interface ErrorResponse {
  errors?: { extensions?: { code?: string } }[];
}

interface RecordId {
  _id: string;
}

function expectCode(body: ErrorResponse, code: string) {
  expect(body.errors?.[0]?.extensions?.code).toBe(code);
}

describe('catalog internationalization with an isolated MongoDB replica set', () => {
  let app: INestApplication<App> | undefined;
  let mongo: MongoMemoryReplSet | undefined;
  let database: DatabaseService;
  let admin: string;
  let user: string;
  let owner: { id: string; token: string };
  let unassigned: string;
  let country: RecordId;
  let city: RecordId;
  let category: RecordId;
  let hotel: RecordId;
  let roomType: RecordId;

  async function gql(query: string, options: CallOptions = {}) {
    const call = request(app!.getHttpServer()).post('/graphql');
    if (options.token) call.set('Authorization', `Bearer ${options.token}`);
    if (options.language !== undefined) {
      call.set('Accept-Language', options.language);
    }
    return (await call.send({ query, variables: options.variables ?? {} }))
      .body;
  }

  function create(
    operation: string,
    inputType: string,
    input: Record<string, unknown>,
    token = admin,
    fields = '_id',
  ) {
    return gql(
      `mutation($input: ${inputType}!) { ${operation}(input: $input) { ${fields} } }`,
      {
        variables: { input },
        token,
      },
    );
  }

  function update(
    operation: string,
    inputType: string,
    id: string,
    input: Record<string, unknown>,
    token = admin,
    fields = '_id',
  ) {
    return gql(
      `mutation($id: ID!, $input: ${inputType}!) { ${operation}(id: $id, input: $input) { ${fields} } }`,
      {
        variables: { id, input },
        token,
      },
    );
  }

  async function login(memberEmail: string) {
    const response = await gql(
      'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
      { variables: { input: { memberEmail, memberPassword: password } } },
    );
    expect(response.errors).toBeUndefined();
    return response.data.login.accessToken as string;
  }

  async function publish(operation: string, id: string) {
    const response = await gql(
      `mutation($id: ID!) { ${operation}(id: $id) { _id } }`,
      {
        variables: { id },
        token: admin,
      },
    );
    expect(response.errors).toBeUndefined();
  }

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1 },
    });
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
      'i18n-admin@example.test',
      password,
      'Administrator',
    );
    const hash = await passwords.hash(password);
    const add = async (name: string, role: MemberRole) => {
      const email = `${name}@example.test`;
      const member = await members.create(email, name, hash, role);
      return { id: member._id, token: await login(email) };
    };
    const [adminToken, userAccount, manager, otherManager] = await Promise.all([
      login('i18n-admin@example.test'),
      add('i18n-user', MemberRole.USER),
      add('i18n-manager', MemberRole.MANAGER),
      add('i18n-other-manager', MemberRole.MANAGER),
    ]);
    admin = adminToken;
    user = userAccount.token;
    owner = manager;
    unassigned = otherManager.token;

    const madeCountry = await create('createCountry', 'CreateCountryInput', {
      countryName: 'Canada',
      countryCode: 'CA',
      countryCurrency: 'CAD',
      countryDescription: 'Canonical Canadian description',
      translations: {
        ko: { name: '캐나다' },
        uz: { name: 'Kanada', description: 'Kanada tavsifi' },
        ru: { name: 'Канада' },
        ja: { name: 'カナダ' },
      },
    });
    expect(madeCountry.errors).toBeUndefined();
    country = madeCountry.data.createCountry;
    const madeCity = await create('createCity', 'CreateCityInput', {
      countryId: country._id,
      cityName: 'Fixture Harbour',
      cityDescription: 'Canonical harbour description',
      cityLatitude: 49.28,
      cityLongitude: -123.12,
      cityTimezone: 'America/Vancouver',
      translations: { ko: { name: '항구 (테스트)+' } },
    });
    expect(madeCity.errors).toBeUndefined();
    city = madeCity.data.createCity;
    const madeCategory = await create('createCategory', 'CreateCategoryInput', {
      categoryName: 'Fixture Stays',
      categoryDescription: 'Canonical category description',
      translations: {
        ko: { name: '숙박 시설', description: '한국어 분류 설명' },
        ru: { name: 'Семейный отдых' },
      },
    });
    expect(madeCategory.errors).toBeUndefined();
    category = madeCategory.data.createCategory;
    const madeAmenity = await create('createAmenity', 'CreateAmenityInput', {
      amenityName: 'Fixture Desk',
      amenityDescription: 'Canonical amenity description',
      translations: {
        ko: { name: '안내 데스크', description: '한국어 편의 시설 설명' },
      },
    });
    expect(madeAmenity.errors).toBeUndefined();

    const madeHotel = await create('createHotel', 'CreateHotelInput', {
      countryId: country._id,
      cityId: city._id,
      categoryId: category._id,
      hotelName: 'Fixture Hotel',
      hotelDescription: 'Canonical hotel description',
      hotelStars: 4,
      hotelAddress: '10 Test Street',
      hotelLocation: { type: 'Point', coordinates: [-123.12, 49.28] },
      hotelCheckIn: '15:00',
      hotelCheckOut: '11:00',
      hotelImages: [cover],
      hotelPolicies: {
        cancellationPolicy: 'Canonical cancellation policy',
        petPolicy: 'Canonical pet policy',
      },
      translations: {
        ko: {
          name: '테스트 호텔',
          description: '한국어 호텔 설명',
          cancellationPolicy: '한국어 취소 정책',
        },
        uz: {
          name: 'Sinov mehmonxonasi',
          description: 'Oʻzbekcha mehmonxona tavsifi',
        },
      },
    });
    expect(madeHotel.errors).toBeUndefined();
    hotel = madeHotel.data.createHotel;
    await publish('publishHotel', hotel._id);
    const assigned = await gql(
      'mutation($id: ID!, $managerId: ID!) { assignHotelManager(id: $id, managerId: $managerId) { managerId } }',
      { variables: { id: hotel._id, managerId: owner.id }, token: admin },
    );
    expect(assigned.errors).toBeUndefined();

    const madeRoomType = await create('createRoomType', 'CreateRoomTypeInput', {
      hotelId: hotel._id,
      roomTypeName: 'Fixture Suite',
      roomDescription: 'Canonical room description',
      roomSize: 30,
      roomMaxAdults: 2,
      roomMaxChildren: 0,
      roomMaxGuests: 2,
      roomBeds: [{ bedType: 'QUEEN', quantity: 1 }],
      roomBasePrice: 15340,
      roomImages: [cover],
      translations: { ko: { name: '테스트 스위트' } },
    });
    expect(madeRoomType.errors).toBeUndefined();
    roomType = madeRoomType.data.createRoomType;
    const room = await create('createRoom', 'CreateRoomInput', {
      hotelId: hotel._id,
      roomTypeId: roomType._id,
      roomNumber: 'P1',
    });
    expect(room.errors).toBeUndefined();
    await publish('publishRoomType', roomType._id);
  }, 120_000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await mongo?.stop();
      vi.unstubAllEnvs();
    }
  });

  it('negotiates all five locales, including regional ranges, quality values and English fallback', async () => {
    const cases = [
      ['en-US', 'Canada'],
      ['ko-KR', '캐나다'],
      ['uz-UZ', 'Kanada'],
      ['ru-RU', 'Канада'],
      ['ja-JP', 'カナダ'],
      ['de-DE', 'Canada'],
      ['de-DE, ko-KR;q=0.4, ja-JP;q=0.9', 'カナダ'],
      ['de-DE, ko-KR;q=0', 'Canada'],
    ];
    for (const [language, name] of cases) {
      const response = await gql(countryQuery, { language });
      expect(response.errors).toBeUndefined();
      expect(response.data.getCountry).toMatchObject({
        _id: country._id,
        countryName: name,
        countrySlug: 'canada',
        countryCode: 'CA',
        countryCurrency: 'CAD',
      });
    }
    expect(
      (await gql(countryQuery, { language: 'ko' })).data.getCountry
        .countryDescription,
    ).toBe('Canonical Canadian description');
    expect(
      (await gql(countryQuery, { language: 'uz' })).data.getCountry
        .countryDescription,
    ).toBe('Kanada tavsifi');
    expect((await gql(countryQuery)).data.getCountry.countryName).toBe(
      'Canada',
    );
  });

  it('keeps locale selection isolated across concurrent GraphQL requests', async () => {
    const languages = [
      ['ko', '캐나다'],
      ['ja', 'カナダ'],
      ['uz', 'Kanada'],
      ['ru', 'Канада'],
      ['en', 'Canada'],
    ];
    const requests = [...languages, ...languages, ...languages];
    const results = await Promise.all(
      requests.map(([language]) => gql(countryQuery, { language })),
    );
    expect(results.map((result) => result.data.getCountry.countryName)).toEqual(
      requests.map(([, name]) => name),
    );
  });

  it('honors a saved member language only when the request has no explicit language', async () => {
    const preference =
      'mutation($input: UpdateMemberInput!) { updateMember(input: $input) { memberPreferredLanguage } }';
    const read = '{ getMe { memberPreferredLanguage } }';
    expect(
      (await gql(read, { token: user })).data.getMe.memberPreferredLanguage,
    ).toBe('en');
    expectCode(
      await gql(preference, {
        token: user,
        variables: { input: { memberPreferredLanguage: 'fr' } },
      }),
      'BAD_USER_INPUT',
    );
    expectCode(
      await gql(preference, {
        variables: { input: { memberPreferredLanguage: 'uz' } },
      }),
      'UNAUTHENTICATED',
    );
    const changed = await gql(preference, {
      token: user,
      variables: { input: { memberPreferredLanguage: 'uz' } },
    });
    expect(changed.data.updateMember.memberPreferredLanguage).toBe('uz');
    expect(
      (await gql(read, { token: user })).data.getMe.memberPreferredLanguage,
    ).toBe('uz');
    expect(
      (await gql(countryQuery, { token: user })).data.getCountry.countryName,
    ).toBe('Kanada');
    expect(
      (await gql(countryQuery, { token: user, language: 'ko-KR' })).data
        .getCountry.countryName,
    ).toBe('캐나다');
    expect(
      (await gql(countryQuery, { token: user, language: 'fr' })).data.getCountry
        .countryName,
    ).toBe('Canada');
    expect(
      (await gql(countryQuery, { token: 'invalid-test-bearer' })).data
        .getCountry.countryName,
    ).toBe('Canada');
  });

  it('localizes catalog listings, details and individual hotel policies while preserving GraphQL field shapes', async () => {
    const queries = [
      [
        '{ getCity(countrySlug: "canada", citySlug: "fixture-harbour") { cityName cityDescription citySlug } }',
        {
          getCity: {
            cityName: '항구 (테스트)+',
            cityDescription: 'Canonical harbour description',
            citySlug: 'fixture-harbour',
          },
        },
      ],
      [
        '{ getCategories(input: {search: "Fixture Stays"}) { total items { categoryName } } getAmenities(input: {search: "Fixture Desk"}) { total items { amenityName amenityDescription } } }',
        {
          getCategories: { total: 1, items: [{ categoryName: '숙박 시설' }] },
          getAmenities: {
            total: 1,
            items: [
              {
                amenityName: '안내 데스크',
                amenityDescription: '한국어 편의 시설 설명',
              },
            ],
          },
        },
      ],
      [
        hotelQuery,
        {
          getHotel: {
            _id: hotel._id,
            hotelName: '테스트 호텔',
            hotelDescription: '한국어 호텔 설명',
            hotelSlug: 'fixture-hotel',
            hotelPolicies: {
              cancellationPolicy: '한국어 취소 정책',
              petPolicy: 'Canonical pet policy',
            },
          },
        },
      ],
      [
        '{ getRoomType(hotelSlug: "fixture-hotel", roomTypeSlug: "fixture-suite") { _id roomTypeName roomDescription roomBasePrice roomCurrency } }',
        {
          getRoomType: {
            _id: roomType._id,
            roomTypeName: '테스트 스위트',
            roomDescription: 'Canonical room description',
            roomBasePrice: 15340,
            roomCurrency: 'CAD',
          },
        },
      ],
    ] as const;
    for (const [query, expected] of queries) {
      const response = await gql(query, { language: 'ko' });
      expect(response.errors).toBeUndefined();
      expect(response.data).toEqual(expected);
    }

    const unlocalized = await gql(hotelQuery, { language: 'ja' });
    expect(unlocalized.data.getHotel.hotelName).toBe('Fixture Hotel');
    expect(unlocalized.data.getHotel.hotelPolicies.cancellationPolicy).toBe(
      'Canonical cancellation policy',
    );
    expectCode(
      await gql(
        '{ getHotel(slug: "fixture-hotel") { translations { ko { name } } } }',
      ),
      'GRAPHQL_VALIDATION_FAILED',
    );
  });

  it('searches canonical and selected-language names literally and preserves pagination', async () => {
    const query =
      'query($search: String!) { getCities(input: {search: $search, pageSize: 1}) { total page pageSize items { cityName } } }';
    const localized = await gql(query, {
      language: 'ko',
      variables: { search: '(테스트)+' },
    });
    expect(localized.data.getCities).toEqual({
      total: 1,
      page: 1,
      pageSize: 1,
      items: [{ cityName: '항구 (테스트)+' }],
    });
    expect(
      (
        await gql(query, {
          language: 'ko',
          variables: { search: 'fixture harbour' },
        })
      ).data.getCities.total,
    ).toBe(1);
    expect(
      (await gql(query, { language: 'uz', variables: { search: '(테스트)+' } }))
        .data.getCities.total,
    ).toBe(0);
    expect(
      (await gql(query, { language: 'ko', variables: { search: '.*' } })).data
        .getCities.total,
    ).toBe(0);
    const unicode = await gql(
      '{ getCategories(input: {search: "СЕМЕЙНЫЙ ОТДЫХ"}) { total items { categoryName } } }',
      { language: 'ru' },
    );
    expect(unicode.data.getCategories).toEqual({
      total: 1,
      items: [{ categoryName: 'Семейный отдых' }],
    });
    const hotelsAndRooms = await gql(
      '{ getHotels(input: {search: "테스트 호텔"}) { total items { hotelName } } getRoomTypesByHotel(hotelSlug: "fixture-hotel", input: {search: "테스트 스위트"}) { total items { roomTypeName } } }',
      { language: 'ko' },
    );
    expect(hotelsAndRooms.data).toEqual({
      getHotels: { total: 1, items: [{ hotelName: '테스트 호텔' }] },
      getRoomTypesByHotel: {
        total: 1,
        items: [{ roomTypeName: '테스트 스위트' }],
      },
    });
  });

  it('validates nested translation writes and patches one language without replacing its sibling fields', async () => {
    const fields =
      'categoryName categoryDescription translations { ko { name description } ru { name } ja { description } }';
    for (const translations of [
      { fr: { name: 'Disallowed locale' } },
      { ko: { countryCode: 'CA' } },
      { ko: { name: '가'.repeat(401) } },
      { ko: { description: '   ' } },
    ]) {
      expectCode(
        await update('updateCategory', 'UpdateCategoryInput', category._id, {
          translations,
        }),
        'BAD_USER_INPUT',
      );
    }
    const [korean, japanese] = await Promise.all([
      update(
        'updateCategory',
        'UpdateCategoryInput',
        category._id,
        { translations: { ko: { name: '새 숙박 시설' } } },
        admin,
        fields,
      ),
      update(
        'updateCategory',
        'UpdateCategoryInput',
        category._id,
        { translations: { ja: { description: '日本語の説明' } } },
        admin,
        fields,
      ),
    ]);
    expect(korean.errors).toBeUndefined();
    expect(japanese.errors).toBeUndefined();
    const updated = await gql(
      `{ getAllCategoriesByAdmin(input: {search: "Fixture Stays"}) { items { ${fields} } } }`,
      {
        token: admin,
        language: 'ko',
      },
    );
    expect(updated.data.getAllCategoriesByAdmin.items).toEqual([
      {
        categoryName: 'Fixture Stays',
        categoryDescription: 'Canonical category description',
        translations: {
          ko: { name: '새 숙박 시설', description: '한국어 분류 설명' },
          ru: { name: 'Семейный отдых' },
          ja: { description: '日本語の説明' },
        },
      },
    ]);
  });

  it('enforces catalog roles and ownership for translations', async () => {
    const hotelPatch = {
      translations: {
        ko: {
          description: '관리자 호텔 설명',
          petPolicy: '한국어 반려동물 정책',
        },
      },
    };
    const roomPatch = {
      translations: { ko: { description: '관리자 객실 설명' } },
    };
    expectCode(
      await update(
        'updateCategory',
        'UpdateCategoryInput',
        category._id,
        { translations: { ko: { name: '권한 없음' } } },
        owner.token,
      ),
      'FORBIDDEN',
    );
    expectCode(
      await update(
        'updateMyHotel',
        'UpdateMyHotelInput',
        hotel._id,
        hotelPatch,
        user,
      ),
      'FORBIDDEN',
    );
    expectCode(
      await update(
        'updateMyHotel',
        'UpdateMyHotelInput',
        hotel._id,
        hotelPatch,
        unassigned,
      ),
      'NOT_FOUND',
    );
    expectCode(
      await update(
        'updateMyHotel',
        'UpdateMyHotelInput',
        hotel._id,
        { translations: { ko: { name: '허용되지 않음' } } },
        owner.token,
      ),
      'BAD_USER_INPUT',
    );
    expectCode(
      await update(
        'updateMyRoomType',
        'UpdateRoomTypeInput',
        roomType._id,
        roomPatch,
        unassigned,
      ),
      'NOT_FOUND',
    );

    const hotelEdited = await update(
      'updateMyHotel',
      'UpdateMyHotelInput',
      hotel._id,
      hotelPatch,
      owner.token,
      'hotelName translations { ko { name description cancellationPolicy petPolicy } uz { name } }',
    );
    expect(hotelEdited.errors).toBeUndefined();
    expect(hotelEdited.data.updateMyHotel).toEqual({
      hotelName: 'Fixture Hotel',
      translations: {
        ko: {
          name: '테스트 호텔',
          description: '관리자 호텔 설명',
          cancellationPolicy: '한국어 취소 정책',
          petPolicy: '한국어 반려동물 정책',
        },
        uz: { name: 'Sinov mehmonxonasi' },
      },
    });
    const roomEdited = await update(
      'updateMyRoomType',
      'UpdateRoomTypeInput',
      roomType._id,
      roomPatch,
      owner.token,
      'roomTypeName translations { ko { name description } }',
    );
    expect(roomEdited.errors).toBeUndefined();
    expect(roomEdited.data.updateMyRoomType).toEqual({
      roomTypeName: 'Fixture Suite',
      translations: {
        ko: { name: '테스트 스위트', description: '관리자 객실 설명' },
      },
    });
    const hotelRead = await gql(
      `query($id: ID!) { getHotelByAdmin(id: $id) { hotelName ${hotelPolicySelection} translations { ko { petPolicy } } } }`,
      {
        token: admin,
        language: 'ko',
        variables: { id: hotel._id },
      },
    );
    expect(hotelRead.data.getHotelByAdmin).toEqual({
      hotelName: 'Fixture Hotel',
      hotelPolicies: {
        cancellationPolicy: 'Canonical cancellation policy',
        petPolicy: 'Canonical pet policy',
      },
      translations: { ko: { petPolicy: '한국어 반려동물 정책' } },
    });
  });

  it.each([
    [
      'en',
      ['United States', 'New York', 'Los Angeles', 'Miami'],
      ['Germany', 'Berlin', 'Munich', 'Hamburg'],
    ],
    [
      'uz',
      ['Amerika Qo‘shma Shtatlari', 'Nyu-York', 'Los-Anjeles', 'Mayami'],
      ['Germaniya', 'Berlin', 'Myunxen', 'Gamburg'],
    ],
    [
      'ko',
      ['미국', '뉴욕', '로스앤젤레스', '마이애미'],
      ['독일', '베를린', '뮌헨', '함부르크'],
    ],
    [
      'ru',
      ['Соединённые Штаты', 'Нью-Йорк', 'Лос-Анджелес', 'Майами'],
      ['Германия', 'Берлин', 'Мюнхен', 'Гамбург'],
    ],
    [
      'ja',
      ['アメリカ合衆国', 'ニューヨーク', 'ロサンゼルス', 'マイアミ'],
      ['ドイツ', 'ベルリン', 'ミュンヘン', 'ハンブルク'],
    ],
  ] as const)('finds each new destination in %s', async (language, us, de) => {
    for (const [countrySlug, code, currency, names, citySpecs] of [
      [
        'united-states',
        'US',
        'USD',
        us,
        [
          ['new-york', 40.71427, -74.00597, 'America/New_York'],
          ['los-angeles', 34.05223, -118.24368, 'America/Los_Angeles'],
          ['miami', 25.77427, -80.19366, 'America/New_York'],
        ],
      ],
      [
        'germany',
        'DE',
        'EUR',
        de,
        [
          ['berlin', 52.52437, 13.41053, 'Europe/Berlin'],
          ['munich', 48.13743, 11.57549, 'Europe/Berlin'],
          ['hamburg', 53.55073, 9.99302, 'Europe/Berlin'],
        ],
      ],
    ] as const) {
      const [name, ...cityNames] = names;
      const { data, errors } = await gql(
        `query($slug: String!, $name: String!) {
          getCountry(slug: $slug) { _id countryName countryCode countryCurrency countryDescription }
          getCountries(input: { search: $name }) { items { countrySlug countryName } }
        }`,
        { language, variables: { slug: countrySlug, name } },
      );
      expect(errors).toBeUndefined();
      expect(data.getCountry).toMatchObject({
        countryName: name,
        countryCode: code,
        countryCurrency: currency,
        countryDescription: expect.stringMatching(/\S/),
      });
      expect(data.getCountries.items).toContainEqual({
        countrySlug,
        countryName: name,
      });

      for (const [
        index,
        [slug, latitude, longitude, timezone],
      ] of citySpecs.entries()) {
        const cityName = cityNames[index];
        const found = await gql(
          `query($country: String!, $slug: String!, $name: String!, $id: ID!) {
            getCity(countrySlug: $country, citySlug: $slug) {
              cityName cityDescription cityLatitude cityLongitude cityTimezone countryId
            }
            getCities(input: { countryId: $id, search: $name }) { items { citySlug cityName } }
            getSearchSuggestions(input: { search: $name }) { cities { name slug countrySlug } }
          }`,
          {
            language,
            variables: {
              country: countrySlug,
              slug,
              name: cityName,
              id: data.getCountry._id,
            },
          },
        );
        expect(found.errors).toBeUndefined();
        expect(found.data.getCity).toEqual({
          cityName,
          cityDescription: expect.stringMatching(/\S/),
          cityLatitude: latitude,
          cityLongitude: longitude,
          cityTimezone: timezone,
          countryId: data.getCountry._id,
        });
        expect(found.data.getCities.items).toContainEqual({
          citySlug: slug,
          cityName,
        });
        expect(found.data.getSearchSuggestions.cities).toContainEqual({
          name: cityName,
          slug,
          countrySlug,
        });
      }
    }
  });

  it('seeds localized records without duplicating rows or overwriting editorial translations', async () => {
    const seedQuery =
      '{ getCountry(slug: "japan") { _id countryName countryDescription updatedAt } getCity(countrySlug: "japan", citySlug: "tokyo") { _id cityName } }';
    const original = await gql(seedQuery);
    const korean = await gql(seedQuery, { language: 'ko' });
    expect(korean.data.getCountry.countryName).toBe('일본');
    expect(korean.data.getCity.cityName).toBe('도쿄');
    expect(korean.data.getCountry.countryDescription).not.toBe(
      original.data.getCountry.countryDescription,
    );
    const change = await update(
      'updateCountry',
      'UpdateCountryInput',
      original.data.getCountry._id,
      {
        countryDescription: 'Canonical editorial description',
        translations: { ko: { name: '편집된 일본' } },
      },
      admin,
      '_id updatedAt',
    );
    expect(change.errors).toBeUndefined();

    const countQuery =
      '{ getCountries { total } getCities { total } getCategories { total } getAmenities { total } }';
    const before = await gql(countQuery);
    await Promise.all([seedDestinations(database), seedAmenities(database)]);
    await Promise.all([seedDestinations(database), seedAmenities(database)]);
    expect((await gql(countQuery)).data).toEqual(before.data);
    expect((await gql(seedQuery)).data.getCountry).toMatchObject({
      _id: original.data.getCountry._id,
      countryDescription: 'Canonical editorial description',
      updatedAt: change.data.updateCountry.updatedAt,
    });
    expect(
      (await gql(seedQuery, { language: 'ko' })).data.getCountry.countryName,
    ).toBe('편집된 일본');
    expect(
      (await gql(seedQuery, { language: 'uz' })).data.getCountry.countryName,
    ).toBe('Yaponiya');
  });
});
