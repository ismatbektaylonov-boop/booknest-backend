import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AmenitySchema } from '../src/amenity/amenity.schema.js';
import { PasswordService } from '../src/auth/password.service.js';
import { RoomNightOccupancySchema } from '../src/availability/room-night-occupancy.schema.js';
import { CategorySchema } from '../src/category/category.schema.js';
import { CitySchema } from '../src/city/city.schema.js';
import { CatalogStatus } from '../src/common/catalog/catalog.dto.js';
import { makeSlug } from '../src/common/catalog/catalog.js';
import { CountrySchema } from '../src/country/country.schema.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelStatus } from '../src/hotel/hotel.enums.js';
import { HotelSchema } from '../src/hotel/hotel.schema.js';
import { MemberService } from '../src/member/member.service.js';
import { BedType, RoomTypeStatus } from '../src/room-type/room-type.enums.js';
import { RoomTypeSchema } from '../src/room-type/room-type.schema.js';
import { RoomStatus } from '../src/room/room.enums.js';
import { RoomSchema } from '../src/room/room.schema.js';
import { seedAmenities } from '../src/scripts/amenity-seed.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const password = 'fixture-member-passphrase';
const fixtureEmail = 'search-member@example.test';
const image = {
  url: 'https://images.example.test/search-fixture',
  alt: 'Fictional search fixture',
  isCover: true,
  sortOrder: 1,
};

function offsetDate(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const checkIn = offsetDate(5);
const checkOut = offsetDate(8);
const dateSelection = { checkIn, checkOut };
const showcase = { adults: 1, hotelName: 'Search Showcase' };
const searchSelection = `
  total page pageSize dateAware
  items {
    hotel { _id hotelName hotelSlug hotelDescription }
    country { _id countryName countrySlug }
    city { _id cityName citySlug }
    category { _id categoryName categorySlug }
    amenities { _id amenityName amenitySlug }
    distanceKm
    offerCount
    offers {
      roomType { _id roomTypeName roomTypeSlug roomMaxGuests }
      roomAmenities { _id amenityName }
      nightlyPrice currency currencyMinorUnits rooms nights estimatedTotalPrice
    }
  }
`;

interface GqlResponse {
  errors?: Array<{ extensions?: { code?: string } }>;
}

interface HotelFixture {
  _id: Types.ObjectId;
  hotelSlug: string;
}

interface RoomFixture {
  _id: Types.ObjectId;
  roomTypeSlug: string;
  rooms: Types.ObjectId[];
}

interface Options {
  token?: string;
  language?: string;
}

describe('multilingual hotel search and availability on isolated MongoDB', () => {
  let replica: MongoMemoryReplSet | undefined;
  let app: INestApplication<App> | undefined;
  let hotels: Awaited<ReturnType<typeof hotelModel>>;
  let types: Awaited<ReturnType<typeof typeModel>>;
  let rooms: Awaited<ReturnType<typeof roomModel>>;
  let occupancy: Awaited<ReturnType<typeof occupancyModel>>;
  let cityId: Types.ObjectId;
  let countryId: Types.ObjectId;
  let categoryId: Types.ObjectId;
  let wifiId: Types.ObjectId;
  let poolId: Types.ObjectId;
  let inactiveAmenityId: Types.ObjectId;
  let token: string;

  let aurora: HotelFixture;
  let birch: HotelFixture;
  let cedar: HotelFixture;
  let fragmented: HotelFixture;
  let overflow: HotelFixture;
  let closed: HotelFixture;
  let primary: RoomFixture;
  let split: RoomFixture;
  let overflowType: RoomFixture;

  function hotelModel(database: DatabaseService) {
    return database.getModel('Hotel', HotelSchema);
  }

  function typeModel(database: DatabaseService) {
    return database.getModel('RoomType', RoomTypeSchema);
  }

  function roomModel(database: DatabaseService) {
    return database.getModel('Room', RoomSchema);
  }

  function occupancyModel(database: DatabaseService) {
    return database.getModel('RoomNightOccupancy', RoomNightOccupancySchema);
  }

  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    options: Options = {},
  ) {
    const call = request(app!.getHttpServer()).post('/graphql');
    if (options.language) call.set('Accept-Language', options.language);
    if (options.token) call.set('Authorization', `Bearer ${options.token}`);
    return (await call.send({ query, variables })).body;
  }

  function expectCode(response: GqlResponse, expected: string) {
    expect(response.errors?.[0]?.extensions?.code).toBe(expected);
  }

  function search(input: Record<string, unknown>, options?: Options) {
    return gql(
      `query($input: SearchHotelsInput!) {
        searchHotels(input: $input) { ${searchSelection} }
      }`,
      { input },
      options,
    );
  }

  function suggestions(search: string, options?: Options, limit = 5) {
    return gql(
      `query($input: SearchSuggestionsInput!) {
        getSearchSuggestions(input: $input) {
          countries { _id name slug }
          cities { _id name slug countrySlug }
          hotels { _id name slug countrySlug }
        }
      }`,
      { input: { search, limit } },
      options,
    );
  }

  function available(
    hotelSlug: string,
    overrides: Record<string, unknown> = {},
    options?: Options,
  ) {
    return gql(
      `query($input: AvailableRoomTypesInput!) {
        getAvailableRoomTypes(input: $input) {
          total page pageSize
          items {
            roomType { _id roomTypeName roomTypeSlug roomMaxAdults roomMaxChildren roomMaxGuests }
            roomAmenities { _id amenityName }
            currency currencyMinorUnits nightlyPrice rooms nights estimatedTotalPrice
          }
        }
      }`,
      { input: { hotelSlug, adults: 1, ...dateSelection, ...overrides } },
      options,
    );
  }

  function check(
    hotelSlug: string,
    roomTypeSlug: string,
    overrides: Record<string, unknown> = {},
  ) {
    return gql(
      `query($input: CheckRoomAvailabilityInput!) {
        checkRoomAvailability(input: $input) {
          available checkIn checkOut nights rooms currency nightlyPrice estimatedTotalPrice
        }
      }`,
      {
        input: {
          hotelSlug,
          roomTypeSlug,
          adults: 1,
          ...dateSelection,
          ...overrides,
        },
      },
    );
  }

  async function createHotel(
    name: string,
    overrides: Record<string, unknown> = {},
  ): Promise<HotelFixture> {
    return hotels.create({
      hotelName: name,
      hotelSlug: makeSlug(name),
      hotelStatus: HotelStatus.ACTIVE,
      hotelStars: 4,
      countryId,
      cityId,
      categoryId,
      hotelDescription: 'Canonical fictional hotel description',
      hotelAddress: '1 Test Street',
      hotelCheckIn: '15:00',
      hotelCheckOut: '11:00',
      hotelImages: [image],
      hotelLocation: { type: 'Point', coordinates: [139.69171, 35.6895] },
      locationPrecision: 'EXACT',
      hotelLocationSource: 'https://source.example.test/location',
      ...overrides,
    });
  }

  async function createType(
    hotel: HotelFixture,
    name: string,
    nightlyPrice: number,
    statuses: RoomStatus[] = [RoomStatus.ACTIVE],
    overrides: Record<string, unknown> = {},
  ): Promise<RoomFixture> {
    const type = await types.create({
      hotelId: hotel._id,
      roomTypeName: name,
      roomTypeSlug: makeSlug(name),
      roomDescription: 'Canonical fictional room description',
      roomSize: 20,
      roomMaxAdults: 2,
      roomMaxChildren: 1,
      roomMaxGuests: 2,
      roomBeds: [{ bedType: BedType.QUEEN, quantity: 1 }],
      roomBasePrice: nightlyPrice,
      roomCurrency: 'USD',
      roomImages: [image],
      roomStatus: RoomTypeStatus.ACTIVE,
      ...overrides,
    });
    const created = await rooms.insertMany(
      statuses.map((roomStatus, index) => ({
        hotelId: hotel._id,
        roomTypeId: type._id,
        roomNumber: `${type.roomTypeSlug.toUpperCase()}-${index + 1}`,
        roomStatus,
      })),
    );
    return {
      _id: type._id,
      roomTypeSlug: type.roomTypeSlug,
      rooms: created.map((room) => room._id),
    };
  }

  beforeAll(async () => {
    replica = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1 },
    });
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MONGODB_URI', replica.getUri());
    vi.stubEnv('JWT_ACCESS_SECRET', randomBytes(32).toString('base64'));
    vi.stubEnv('JWT_REFRESH_SECRET', randomBytes(32).toString('base64'));
    vi.stubEnv('MAX_STAY_NIGHTS', '30');
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const database = app.get(DatabaseService);
    await database.waitForConnection();
    await Promise.all([seedDestinations(database), seedAmenities(database)]);
    const [cityModel, categoryModel, amenityModel, countryModel] =
      await Promise.all([
        database.getModel('City', CitySchema),
        database.getModel('Category', CategorySchema),
        database.getModel('Amenity', AmenitySchema),
        database.getModel('Country', CountrySchema),
      ]);
    const [tokyo, luxury, wifi, pool] = await Promise.all([
      cityModel.findOne({ citySlug: 'tokyo' }).orFail(),
      categoryModel.findOne({ categorySlug: 'luxury-hotels' }).orFail(),
      amenityModel.findOne({ amenitySlug: 'free-wi-fi' }).orFail(),
      amenityModel.findOne({ amenitySlug: 'swimming-pool' }).orFail(),
    ]);
    cityId = tokyo._id;
    countryId = tokyo.countryId;
    categoryId = luxury._id;
    wifiId = wifi._id;
    poolId = pool._id;
    [hotels, types, rooms, occupancy] = await Promise.all([
      hotelModel(database),
      typeModel(database),
      roomModel(database),
      occupancyModel(database),
    ]);

    const inactiveCity = await cityModel.create({
      cityName: 'Private Tokyo Fixture',
      citySlug: 'private-tokyo-fixture',
      countryId,
      cityLatitude: 35.68,
      cityLongitude: 139.69,
      cityTimezone: 'Asia/Tokyo',
      cityStatus: CatalogStatus.INACTIVE,
    });
    const inactiveCategory = await categoryModel.create({
      categoryName: 'Private Search Category',
      categorySlug: 'private-search-category',
      categoryStatus: CatalogStatus.INACTIVE,
    });
    const inactiveCountry = await countryModel.create({
      countryName: 'Private Country Fixture',
      countrySlug: 'private-country-fixture',
      countryCode: 'CA',
      countryCurrency: 'CAD',
      countryStatus: CatalogStatus.INACTIVE,
    });
    const publicCity = await cityModel.create({
      cityName: 'Private Country City Fixture',
      citySlug: 'private-country-city-fixture',
      countryId: inactiveCountry._id,
      cityLatitude: 43.65,
      cityLongitude: -79.38,
      cityTimezone: 'America/Toronto',
    });
    const inactiveAmenity = await amenityModel.create({
      amenityName: 'Private Amenity Fixture',
      amenitySlug: 'private-amenity-fixture',
      amenityStatus: CatalogStatus.INACTIVE,
    });
    inactiveAmenityId = inactiveAmenity._id;
    const [draft, hiddenCity, hiddenCategory, hiddenCountry] =
      await Promise.all([
        createHotel('Search Showcase Unpublished', {
          hotelStatus: HotelStatus.DRAFT,
        }),
        createHotel('Search Showcase Hidden City', {
          cityId: inactiveCity._id,
        }),
        createHotel('Search Showcase Hidden Category', {
          categoryId: inactiveCategory._id,
        }),
        createHotel('Search Showcase Hidden Country', {
          countryId: inactiveCountry._id,
          cityId: publicCity._id,
        }),
      ]);
    await Promise.all(
      [draft, hiddenCity, hiddenCategory, hiddenCountry].map((hotel) =>
        createType(hotel, 'Private Suite', 9000),
      ),
    );

    aurora = await createHotel('Search Showcase Aurora', {
      hotelAmenities: [wifiId, inactiveAmenityId],
      hotelFeatured: true,
      translations: {
        uz: { name: 'Avrora mehmonxonasi' },
        ko: { name: '오로라(테스트)+' },
        ru: { name: 'Отель Аврора' },
        ja: { name: 'オーロラホテル' },
      },
    });
    birch = await createHotel('Search Showcase Birch', {
      hotelLocation: { type: 'Point', coordinates: [139.71, 35.6895] },
      hotelStars: 3,
    });
    cedar = await createHotel('Search Showcase Cedar', {
      hotelLocation: { type: 'Point', coordinates: [140.1, 35.6895] },
      hotelStars: 5,
    });
    fragmented = await createHotel('Fragmented Night Fixture');
    overflow = await createHotel('Price Overflow Fixture');
    closed = await createHotel('Closed Inventory Fixture');

    const future = [
      createType(
        aurora,
        'Principal Suite',
        15000,
        [
          RoomStatus.ACTIVE,
          RoomStatus.ACTIVE,
          RoomStatus.MAINTENANCE,
          RoomStatus.OUT_OF_SERVICE,
          RoomStatus.ARCHIVED,
        ],
        {
          roomAmenities: [poolId, inactiveAmenityId],
          translations: { ko: { name: '시험 스위트' } },
        },
      ),
      createType(fragmented, 'Split Suite', 11000, [
        RoomStatus.ACTIVE,
        RoomStatus.ACTIVE,
      ]),
      createType(overflow, 'Overflow Suite', Number.MAX_SAFE_INTEGER),
      createType(aurora, 'Yen Suite', 12000, [RoomStatus.ACTIVE], {
        roomCurrency: 'JPY',
      }),
      createType(aurora, 'Private Draft Suite', 9000, [RoomStatus.ACTIVE], {
        roomStatus: RoomTypeStatus.DRAFT,
      }),
      createType(birch, 'Birch Suite', 20000),
      createType(cedar, 'Cedar Suite', 20000),
      createType(closed, 'Out of Service Suite', 18000, [
        RoomStatus.MAINTENANCE,
        RoomStatus.OUT_OF_SERVICE,
        RoomStatus.ARCHIVED,
      ]),
    ] as const;
    [primary, split, overflowType] = await Promise.all(future);

    await occupancy.insertMany([
      { roomId: primary.rooms[0], stayDate: offsetDate(4) },
      { roomId: primary.rooms[1], stayDate: checkOut },
      { roomId: split.rooms[0], stayDate: offsetDate(6) },
      { roomId: split.rooms[1], stayDate: offsetDate(7) },
      { roomId: split.rooms[0], stayDate: offsetDate(9) },
      { roomId: split.rooms[1], stayDate: offsetDate(9) },
    ]);

    const members = app.get(MemberService);
    const passwords = app.get(PasswordService);
    await members.create(
      fixtureEmail,
      'search-member',
      await passwords.hash(password),
    );
    const login = await gql(
      'mutation($input: LoginInput!) { login(input: $input) { accessToken } }',
      { input: { memberEmail: fixtureEmail, memberPassword: password } },
    );
    expect(login.errors).toBeUndefined();
    token = login.data.login.accessToken as string;
  }, 120_000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await replica?.stop();
      vi.unstubAllEnvs();
    }
  });

  it('resolves all five destination names to the same hotels and localizes nested data', async () => {
    const locales = [
      ['en-US', 'Japan', 'Tokyo', 'Search Showcase Aurora', 'Free Wi-Fi'],
      ['uz-UZ', 'Yaponiya', 'Tokio', 'Avrora mehmonxonasi', 'Bepul Wi-Fi'],
      ['ko-KR', '일본', '도쿄', '오로라(테스트)+', '무료 와이파이'],
      ['ru-RU', 'Япония', 'Токио', 'Отель Аврора', 'Бесплатный Wi-Fi'],
      ['ja-JP', '日本', '東京', 'オーロラホテル', '無料Wi-Fi'],
    ] as const;
    const ids = [aurora, birch, cedar].map(({ _id }) => _id.toString()).sort();

    await Promise.all(
      locales.map(
        async ([language, destination, cityName, hotelName, amenityName]) => {
          const response = await search(
            { ...showcase, destination },
            { language },
          );
          expect(response.errors).toBeUndefined();
          const results = response.data.searchHotels;
          expect(results.total).toBe(3);
          expect(
            results.items
              .map((item: { hotel: { _id: string } }) => item.hotel._id)
              .sort(),
          ).toEqual(ids);
          expect(results.items).toContainEqual(
            expect.objectContaining({
              hotel: {
                _id: aurora._id.toString(),
                hotelName,
                hotelSlug: aurora.hotelSlug,
                hotelDescription: 'Canonical fictional hotel description',
              },
              country: {
                _id: countryId.toString(),
                countryName: destination,
                countrySlug: 'japan',
              },
              city: { _id: cityId.toString(), cityName, citySlug: 'tokyo' },
              category: expect.objectContaining({
                _id: categoryId.toString(),
                categorySlug: 'luxury-hotels',
              }),
              amenities: [
                {
                  _id: wifiId.toString(),
                  amenityName,
                  amenitySlug: 'free-wi-fi',
                },
              ],
            }),
          );
        },
      ),
    );

    const fallback = await search(
      { ...showcase, featured: true },
      { language: 'fr-FR' },
    );
    expect(fallback.errors).toBeUndefined();
    expect(fallback.data.searchHotels.items[0].hotel.hotelName).toBe(
      'Search Showcase Aurora',
    );
    const korean = await search(
      { ...showcase, featured: true },
      { language: 'ko' },
    );
    expect(korean.errors).toBeUndefined();
    expect(korean.data.searchHotels.items[0].offers).toContainEqual(
      expect.objectContaining({
        roomType: expect.objectContaining({
          _id: primary._id.toString(),
          roomTypeName: '시험 스위트',
        }),
        roomAmenities: [{ _id: poolId.toString(), amenityName: '수영장' }],
      }),
    );
    expect(korean.data.searchHotels.items[0].category.categoryName).toBe(
      '럭셔리 호텔',
    );
  });

  it('returns localized suggestions with stable IDs and treats punctuation literally', async () => {
    const japan = await suggestions('일본', { language: 'ko' });
    expect(japan.errors).toBeUndefined();
    expect(japan.data.getSearchSuggestions.countries).toEqual([
      { _id: countryId.toString(), name: '일본', slug: 'japan' },
    ]);

    const tokyo = await suggestions('東京', { language: 'ja-JP' });
    expect(tokyo.errors).toBeUndefined();
    expect(tokyo.data.getSearchSuggestions.cities).toEqual([
      {
        _id: cityId.toString(),
        name: '東京',
        slug: 'tokyo',
        countrySlug: 'japan',
      },
    ]);

    const literal = await search(
      { adults: 1, hotelName: '오로라(테스트)+' },
      { language: 'ko-KR' },
    );
    expect(literal.errors).toBeUndefined();
    expect(literal.data.searchHotels.items).toEqual([
      expect.objectContaining({
        hotel: expect.objectContaining({ _id: aurora._id.toString() }),
      }),
    ]);
    const hotel = await suggestions(
      '오로라(테스트)+',
      { language: 'ko-KR' },
      1,
    );
    expect(hotel.errors).toBeUndefined();
    expect(hotel.data.getSearchSuggestions.hotels).toEqual([
      {
        _id: aurora._id.toString(),
        name: '오로라(테스트)+',
        slug: aurora.hotelSlug,
        countrySlug: 'japan',
      },
    ]);
    const limited = await suggestions('Search Showcase', undefined, 1);
    expect(limited.errors).toBeUndefined();
    expect(limited.data.getSearchSuggestions.hotels).toHaveLength(1);
    const punctuation = await suggestions('.*');
    expect(punctuation.errors).toBeUndefined();
    expect(punctuation.data.getSearchSuggestions).toEqual({
      countries: [],
      cities: [],
      hotels: [],
    });
  });

  it('uses the authenticated member preference and lets a supported header override it', async () => {
    const change = await gql(
      'mutation($input: UpdateMemberInput!) { updateMember(input: $input) { memberPreferredLanguage } }',
      { input: { memberPreferredLanguage: 'ko' } },
      { token },
    );
    expect(change.errors).toBeUndefined();
    expect(change.data.updateMember.memberPreferredLanguage).toBe('ko');
    const [preferred, overridden] = await Promise.all([
      search({ ...showcase, featured: true, destination: '일본' }, { token }),
      search(
        { ...showcase, featured: true, destination: 'Japan' },
        { token, language: 'en-US' },
      ),
    ]);
    expect(preferred.errors).toBeUndefined();
    expect(overridden.errors).toBeUndefined();
    expect(preferred.data.searchHotels.items[0].hotel.hotelName).toBe(
      '오로라(테스트)+',
    );
    expect(overridden.data.searchHotels.items[0].hotel.hotelName).toBe(
      'Search Showcase Aurora',
    );
  });

  it('intersects catalog, hotel and room filters without admitting unpublished parents', async () => {
    const filters = {
      ...showcase,
      categoryIds: [categoryId.toString()],
      hotelAmenityIds: [wifiId.toString()],
      roomAmenityIds: [poolId.toString()],
      stars: [4, 5],
      featured: true,
    };
    const [response, bySlug] = await Promise.all([
      search({
        ...filters,
        countryId: countryId.toString(),
        cityId: cityId.toString(),
      }),
      search({ ...filters, countrySlug: 'japan', citySlug: 'tokyo' }),
    ]);
    expect(response.errors).toBeUndefined();
    expect(response.data.searchHotels).toMatchObject({
      total: 1,
      items: [
        {
          hotel: { _id: aurora._id.toString() },
          offerCount: 1,
          offers: [{ roomType: { _id: primary._id.toString() } }],
        },
      ],
    });
    expect(bySlug).toEqual(response);
    expectCode(
      await search({
        ...filters,
        countryId: countryId.toString(),
        countrySlug: 'japan',
      }),
      'BAD_USER_INPUT',
    );

    const publicItems = await search(showcase);
    expect(publicItems.errors).toBeUndefined();
    expect(publicItems.data.searchHotels.total).toBe(3);
    const publicSuggestions = await suggestions('Search Showcase');
    expect(publicSuggestions.errors).toBeUndefined();
    expect(
      publicSuggestions.data.getSearchSuggestions.hotels
        .map(({ _id }: { _id: string }) => _id)
        .sort(),
    ).toEqual([aurora, birch, cedar].map(({ _id }) => _id.toString()).sort());

    const matchesInactive = await Promise.all([
      search({ ...showcase, hotelAmenityIds: [inactiveAmenityId.toString()] }),
      search({ ...showcase, roomAmenityIds: [inactiveAmenityId.toString()] }),
    ]);
    for (const result of matchesInactive) {
      expect(result.errors).toBeUndefined();
      expect(result.data.searchHotels).toMatchObject({ total: 0, items: [] });
    }
  });

  it('uses whole-room capacity and counts active inventory over a half-open date range', async () => {
    const options = { adults: 2, children: 2, rooms: 2 };
    const [page, result] = await Promise.all([
      available(aurora.hotelSlug, options, { language: 'ko-KR' }),
      check(aurora.hotelSlug, primary.roomTypeSlug, options),
    ]);
    expect(page.errors).toBeUndefined();
    expect(page.data.getAvailableRoomTypes).toMatchObject({
      total: 1,
      items: [
        {
          roomType: {
            _id: primary._id.toString(),
            roomTypeName: '시험 스위트',
          },
          rooms: 2,
          nights: 3,
          currency: 'USD',
          nightlyPrice: 15000,
          estimatedTotalPrice: 90000,
        },
      ],
    });
    expect(result.errors).toBeUndefined();
    expect(result.data.checkRoomAvailability).toEqual({
      ...dateSelection,
      available: true,
      rooms: 2,
      nights: 3,
      currency: 'USD',
      nightlyPrice: 15000,
      estimatedTotalPrice: 90000,
    });
    for (const overrides of [
      { adults: 3, rooms: 3 },
      { adults: 3, children: 2, rooms: 2 },
      { adults: 5, rooms: 2 },
      { adults: 2, children: 3, rooms: 2 },
    ]) {
      const unavailable = await check(
        aurora.hotelSlug,
        primary.roomTypeSlug,
        overrides,
      );
      expect(unavailable.errors).toBeUndefined();
      expect(unavailable.data.checkRoomAvailability).toMatchObject({
        available: false,
        nightlyPrice: null,
        estimatedTotalPrice: null,
      });
    }
    expectCode(
      await check(aurora.hotelSlug, primary.roomTypeSlug, {
        adults: 1,
        rooms: 2,
      }),
      'BAD_USER_INPUT',
    );
    const operational = await available(closed.hotelSlug);
    expect(operational.errors).toBeUndefined();
    expect(operational.data.getAvailableRoomTypes).toMatchObject({
      total: 0,
      items: [],
    });
  });

  it('requires the same physical room across all nights and excludes fully occupied dates', async () => {
    const [undated, dated, singleNight, occupied, fragmentedStay] =
      await Promise.all([
        search({ adults: 1, hotelName: 'Fragmented Night Fixture' }),
        search({
          adults: 1,
          hotelName: 'Fragmented Night Fixture',
          ...dateSelection,
        }),
        check(fragmented.hotelSlug, split.roomTypeSlug, {
          checkOut: offsetDate(6),
        }),
        check(fragmented.hotelSlug, split.roomTypeSlug, {
          checkIn: offsetDate(9),
          checkOut: offsetDate(10),
        }),
        check(fragmented.hotelSlug, split.roomTypeSlug),
      ]);
    expect(undated.errors).toBeUndefined();
    expect(undated.data.searchHotels.total).toBe(1);
    expect(dated.errors).toBeUndefined();
    expect(dated.data.searchHotels).toMatchObject({ total: 0, items: [] });
    expect(singleNight.errors).toBeUndefined();
    expect(singleNight.data.checkRoomAvailability).toMatchObject({
      available: true,
      nights: 1,
    });
    expect(occupied.errors).toBeUndefined();
    expect(occupied.data.checkRoomAvailability.available).toBe(false);
    expect(fragmentedStay.errors).toBeUndefined();
    expect(fragmentedStay.data.checkRoomAvailability.available).toBe(false);
    await expect(
      occupancy.create({ roomId: primary.rooms[0], stayDate: offsetDate(4) }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects invalid, partial, past and excessive date ranges', async () => {
    const invalid = [
      { checkIn },
      { checkIn, checkOut: checkIn },
      { checkIn: '2099-02-29', checkOut: '2099-03-01' },
      { checkIn: offsetDate(-3), checkOut: checkIn },
      { checkIn, checkOut: offsetDate(36) },
      { checkIn: `${checkIn}T00:00:00Z`, checkOut },
    ];
    for (const dates of invalid) {
      expectCode(await search({ ...showcase, ...dates }), 'BAD_USER_INPUT');
    }
    expectCode(
      await available(aurora.hotelSlug, {
        checkIn: offsetDate(-3),
        checkOut: checkIn,
      }),
      'BAD_USER_INPUT',
    );
    const long = await check(aurora.hotelSlug, primary.roomTypeSlug, {
      checkOut: offsetDate(35),
    });
    expect(long.errors).toBeUndefined();
    expect(long.data.checkRoomAvailability.nights).toBe(30);
  });

  it('evaluates the same calendar date separately for hotels in different timezones', async () => {
    const cities = await app!.get(DatabaseService).getModel('City', CitySchema);
    const paris = await cities.findOne({ citySlug: 'paris' }).orFail();
    paris.cityTimezone = 'europe/paris';
    await paris.save();
    const [east, west] = await Promise.all([
      createHotel('Local Calendar Fixture East'),
      createHotel('Local Calendar Fixture West', {
        cityId: paris._id,
        countryId: paris.countryId,
      }),
    ]);
    await Promise.all([
      createType(east, 'Calendar Suite', 15000),
      createType(west, 'Calendar Suite', 15000),
    ]);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-03-31T15:30:00.000Z'));
    const dates = { checkIn: '2030-03-31', checkOut: '2030-04-01' };
    try {
      const worldwide = await search({
        adults: 1,
        hotelName: 'Local Calendar Fixture',
        ...dates,
      });
      expect(worldwide.errors).toBeUndefined();
      expect(worldwide.data.searchHotels).toMatchObject({
        total: 1,
        dateAware: true,
        items: [
          { hotel: { _id: west._id.toString() }, offers: [{ nights: 1 }] },
        ],
      });
      const western = await available(west.hotelSlug, dates);
      expect(western.errors).toBeUndefined();
      expect(western.data.getAvailableRoomTypes.total).toBe(1);
      expectCode(await available(east.hotelSlug, dates), 'BAD_USER_INPUT');
    } finally {
      vi.useRealTimers();
    }
  });

  it('filters availability and currency before paginating and keeps price ties stable', async () => {
    const found = await search({
      ...showcase,
      ...dateSelection,
      adults: 2,
      rooms: 2,
      pageSize: 1,
    });
    expect(found.errors).toBeUndefined();
    expect(found.data.searchHotels).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 1,
      dateAware: true,
      items: [{ hotel: { _id: aurora._id.toString() } }],
    });

    const priced = { ...showcase, currency: 'USD', sort: 'PRICE_ASC' };
    const full = await search(priced);
    expect(full.errors).toBeUndefined();
    expect(full.data.searchHotels.total).toBe(3);
    expect(full.data.searchHotels.items[0].hotel._id).toBe(
      aurora._id.toString(),
    );
    expect(full.data.searchHotels.items[0].offers).toEqual([
      expect.objectContaining({ currency: 'USD', nightlyPrice: 15000 }),
    ]);
    const pages = await Promise.all(
      [1, 2, 3].map((page) => search({ ...priced, page, pageSize: 1 })),
    );
    pages.forEach((item) => {
      expect(item.errors).toBeUndefined();
      expect(item.data.searchHotels.total).toBe(3);
    });
    expect(pages.map((item) => item.data.searchHotels.items[0])).toEqual(
      full.data.searchHotels.items,
    );

    const priceRange = await search({
      ...showcase,
      ...dateSelection,
      currency: 'USD',
      minPrice: 15000,
      maxPrice: 15000,
    });
    expect(priceRange.errors).toBeUndefined();
    expect(priceRange.data.searchHotels).toMatchObject({
      total: 1,
      items: [
        { offers: [{ nightlyPrice: 15000, estimatedTotalPrice: 45000 }] },
      ],
    });
    const mix = await search({ ...showcase, featured: true });
    expect(mix.errors).toBeUndefined();
    expect(mix.data.searchHotels.dateAware).toBe(false);
    expect(mix.data.searchHotels.items[0].offers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currency: 'USD', currencyMinorUnits: 2 }),
        expect.objectContaining({ currency: 'JPY', currencyMinorUnits: 0 }),
      ]),
    );
    for (const invalid of [
      { sort: 'PRICE_ASC' },
      { minPrice: 1000 },
      { currency: 'USD', minPrice: 20000, maxPrice: 10000 },
      { pageSize: 1000 },
    ]) {
      expectCode(await search({ ...showcase, ...invalid }), 'BAD_USER_INPUT');
    }
  });

  it('bounds distances and orders geospatial matches by distance', async () => {
    const geo = { latitude: 35.6895, longitude: 139.69171, radiusKm: 10 };
    const matches = await search({ ...showcase, geo, sort: 'DISTANCE_ASC' });
    expect(matches.errors).toBeUndefined();
    expect(matches.data.searchHotels).toMatchObject({
      total: 2,
      items: [
        { hotel: { _id: aurora._id.toString() } },
        { hotel: { _id: birch._id.toString() } },
      ],
    });
    const [first, second] = matches.data.searchHotels.items;
    expect(first.distanceKm).toBeCloseTo(0);
    expect(second.distanceKm).toBeGreaterThan(first.distanceKm);
    expect(second.distanceKm).toBeLessThan(10);
    expectCode(
      await search({ ...showcase, sort: 'DISTANCE_ASC' }),
      'BAD_USER_INPUT',
    );
    expectCode(
      await search({ ...showcase, geo: { ...geo, latitude: 91 } }),
      'BAD_USER_INPUT',
    );
    expectCode(
      await search({ ...showcase, geo: { ...geo, radiusKm: 1001 } }),
      'BAD_USER_INPUT',
    );
  });

  it('exposes offer information without exposing physical rooms, occupancy or managers', async () => {
    const response = await search({
      ...showcase,
      featured: true,
      ...dateSelection,
    });
    expect(response.errors).toBeUndefined();
    const payload = JSON.stringify(response.data);
    expect(payload).not.toContain('PRINCIPAL-SUITE-1');
    expect(payload).not.toContain(primary.rooms[0].toString());

    const invalid = await gql(
      `query($input: SearchHotelsInput!) {
        searchHotels(input: $input) {
          items { hotel { managerId } offers { roomId roomNumber stayDate } }
        }
      }`,
      { input: showcase },
    );
    expectCode(invalid, 'GRAPHQL_VALIDATION_FAILED');
  });

  it('does not expose unsafe estimates for large nightly prices', async () => {
    const undated = await search({
      adults: 1,
      hotelName: 'Price Overflow Fixture',
    });
    expect(undated.errors).toBeUndefined();
    expect(undated.data.searchHotels).toMatchObject({
      total: 1,
      items: [
        {
          offers: [
            {
              nightlyPrice: Number.MAX_SAFE_INTEGER,
              estimatedTotalPrice: null,
            },
          ],
        },
      ],
    });
    const result = await check(overflow.hotelSlug, overflowType.roomTypeSlug);
    expectCode(result, 'BAD_USER_INPUT');
  });
});
