import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { BookingService } from '../src/booking/booking.service.js';
import { BookingStore } from '../src/booking/booking.store.js';
import { CategorySchema } from '../src/category/category.schema.js';
import { CitySchema } from '../src/city/city.schema.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelSchema } from '../src/hotel/hotel.schema.js';
import { MemberRole, MemberSchema } from '../src/member/member.schema.js';
import { RoomTypeSchema } from '../src/room-type/room-type.schema.js';
import { RoomSchema } from '../src/room/room.schema.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const origin = 'http://localhost:7006';
const compiled = process.env.BOOKNEST_COMPILED_SMOKE === '1';
const endpoint = 'http://127.0.0.1:7005';
const bookingFields =
  '_id bookingReference bookingStatus paymentStatus isDemo hotelName roomTypeName holdExpiresAt confirmedAt cancelledAt completedAt priceSnapshot { currency currencyMinorUnits nightlyPrice totalPrice numberOfRooms numberOfNights }';
const dateAt = (offset: number) =>
  new Date(Date.now() + 86_400_000 * offset).toISOString().slice(0, 10);

describe('booking with an isolated replica set', () => {
  let app: INestApplication<App> | undefined;
  let replica: MongoMemoryReplSet | undefined;
  let server: ChildProcess | undefined;
  let database: DatabaseService;
  let store: BookingStore;
  let user: string;
  let other: string;
  let admin: string;
  let manager: string;
  let managerId: string;
  let otherManagerId: string;
  let hotelId: string;
  let typeId: string;
  let cityId: string;
  let roomId: string;
  let secondRoomId: string;

  const client = () => request(compiled ? endpoint : app!.getHttpServer());
  async function gql(
    query: string,
    variables = {},
    token?: string,
    language?: string,
  ) {
    const call = client().post('/graphql').set('Origin', origin);
    if (token) call.set('Authorization', 'Bearer ' + token);
    if (language) call.set('Accept-Language', language);
    return (await call.send({ query, variables })).body;
  }
  function holdInput(overrides = {}) {
    return {
      hotelId,
      roomTypeId: typeId,
      checkIn: dateAt(5),
      checkOut: dateAt(8),
      adults: 1,
      idempotencyKey: randomUUID(),
      expectedNightlyPrice: 15000,
      expectedCurrency: 'JPY',
      guestInformation: {
        firstName: '明子',
        lastName: 'テスト',
        email: 'guest@example.test',
        phone: '+819012345678',
      },
      ...overrides,
    };
  }
  const hold = (
    input = holdInput(),
    actor: string | null = user,
    language?: string,
  ) =>
    gql(
      `mutation($input:CreateBookingHoldInput!){createBookingHold(input:$input){${bookingFields}}}`,
      { input },
      actor ?? undefined,
      language,
    );
  const operation = (
    name: string,
    input: object,
    token = user,
    language?: string,
  ) => {
    const mutation = /^(confirm|cancel|complete)/.test(name);
    const type = name.startsWith('cancel')
      ? 'CancelBookingInput'
      : 'BookingLookupInput';
    return gql(
      `${mutation ? 'mutation' : 'query'}($input:${type}!){${name}(input:$input){${bookingFields}}}`,
      { input },
      token,
      language,
    );
  };
  const code = (response: { errors?: { extensions: { code: string } }[] }) =>
    response.errors?.[0]?.extensions.code;
  async function availability(checkIn = dateAt(5), checkOut = dateAt(8)) {
    return gql(
      `query($input:CheckRoomAvailabilityInput!){
      checkRoomAvailability(input:$input){available isDemo}
    }`,
      {
        input: {
          hotelSlug: 'reservation-fixture',
          roomTypeSlug: 'fixture-suite',
          checkIn,
          checkOut,
          adults: 1,
        },
      },
    );
  }
  const search = (checkIn = dateAt(5), checkOut = dateAt(8)) =>
    gql(
      'query($input:SearchHotelsInput!){searchHotels(input:$input){total dateAware}}',
      {
        input: {
          adults: 1,
          hotelName: 'Reservation Fixture',
          checkIn,
          checkOut,
        },
      },
    );

  beforeAll(async () => {
    replica = await MongoMemoryReplSet.create({
      binary: { version: '8.0.18' },
      replSet: { count: 1 },
    });
    const uri = replica.getUri();
    expect(uri).toMatch(/^mongodb:\/\/127\.0\.0\.1:/);
    const env = {
      NODE_ENV: 'test',
      PORT: '7005',
      CORS_ORIGIN: origin,
      MONGODB_URI: uri,
      JWT_ACCESS_SECRET: randomBytes(48).toString('base64'),
      JWT_REFRESH_SECRET: randomBytes(48).toString('base64'),
    };
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const { AppModule } = await import('../src/app.module.js');
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    await app.init();
    database = app.get(DatabaseService);
    store = app.get(BookingStore);
    await database.waitForConnection();
    await seedDestinations(database);
    if (compiled) {
      server = spawn(process.execPath, ['dist/main.js'], {
        env: { PATH: process.env.PATH, ...env },
        stdio: 'ignore',
      });
      for (let attempt = 0; attempt < 80; attempt++) {
        if (server.exitCode !== null) throw new Error('Compiled server exited');
        const response = await fetch(endpoint + '/health/ready').catch(
          () => undefined,
        );
        if (response?.ok) break;
        await delay(100);
      }
      expect((await client().get('/health/ready')).status).toBe(200);
    }
    const members = await database.getModel('Member', MemberSchema);
    const password = 'test-only-passphrase-for-booking';
    const memberPassword = await app.get(PasswordService).hash(password);
    const makeMember = async (name: string, memberRole: MemberRole) => {
      const memberEmail = name + '@example.test';
      const member = await members.create({
        memberEmail,
        memberPassword,
        memberNick: name,
        memberRole,
        memberPreferredLanguage: name === 'customer' ? 'ko' : 'en',
      });
      const result = await gql(
        'mutation($input:LoginInput!){login(input:$input){accessToken}}',
        { input: { memberEmail, memberPassword: password } },
      );
      expect(result.errors).toBeUndefined();
      return {
        id: member._id.toHexString(),
        token: result.data.login.accessToken as string,
      };
    };
    user = (await makeMember('customer', MemberRole.USER)).token;
    other = (await makeMember('other', MemberRole.USER)).token;
    admin = (await makeMember('admin', MemberRole.ADMIN)).token;
    const assigned = await makeMember('manager', MemberRole.MANAGER);
    manager = assigned.token;
    managerId = assigned.id;
    otherManagerId = (await makeMember('incoming', MemberRole.MANAGER)).id;

    const city = await (
      await database.getModel('City', CitySchema)
    )
      .findOne({ citySlug: 'tokyo' })
      .orFail();
    const category = await (
      await database.getModel('Category', CategorySchema)
    )
      .findOne({ categorySlug: 'luxury-hotels' })
      .orFail();
    cityId = city._id.toHexString();
    const hotels = await database.getModel('Hotel', HotelSchema);
    const hotel = await hotels.create({
      hotelName: 'Reservation Fixture',
      hotelSlug: 'reservation-fixture',
      hotelStatus: 'ACTIVE',
      hotelStars: 4,
      managerId,
      countryId: city.countryId,
      cityId: city._id,
      categoryId: category._id,
      translations: {
        ko: { name: '예약 호텔' },
        ja: { name: '予約ホテル', description: 'Fixture' },
      },
    });
    hotelId = hotel._id.toHexString();
    const types = await database.getModel('RoomType', RoomTypeSchema);
    const type = await types.create({
      hotelId,
      roomTypeName: 'Fixture Suite',
      roomTypeSlug: 'fixture-suite',
      isDemo: true,
      roomStatus: 'ACTIVE',
      roomMaxAdults: 2,
      roomMaxChildren: 1,
      roomMaxGuests: 2,
      roomSize: 20,
      roomCurrency: 'JPY',
      roomBasePrice: 15000,
      roomBeds: [{ bedType: 'QUEEN', quantity: 1 }],
      translations: { ja: { name: 'スイート' } },
    });
    typeId = type._id.toHexString();
    const rooms = await database.getModel('Room', RoomSchema);
    roomId = (
      await rooms.create({
        hotelId,
        roomTypeId: typeId,
        roomNumber: '101',
        isDemo: true,
      })
    )._id.toHexString();
    secondRoomId = (
      await rooms.create({
        hotelId,
        roomTypeId: typeId,
        roomNumber: '102',
        isDemo: true,
        roomStatus: 'MAINTENANCE',
      })
    )._id.toHexString();
  }, 45_000);

  beforeEach(async () => {
    await (await store.bookings()).deleteMany({});
    await (await store.occupancy()).deleteMany({});
    const rooms = await database.getModel('Room', RoomSchema);
    await rooms.findByIdAndUpdate(roomId, { roomStatus: 'ACTIVE' });
    await rooms.findByIdAndUpdate(secondRoomId, { roomStatus: 'MAINTENANCE' });
    const hotels = await database.getModel('Hotel', HotelSchema);
    await hotels.findByIdAndUpdate(hotelId, { managerId });
    const types = await database.getModel('RoomType', RoomTypeSchema);
    await types.findByIdAndUpdate(typeId, { roomBasePrice: 15000 });
  });

  afterAll(async () => {
    if (server?.exitCode === null && server.signalCode === null) {
      const done = once(server, 'exit');
      server.kill('SIGTERM');
      await done;
    }
    await app?.close();
    await replica?.stop();
    vi.unstubAllEnvs();
  });

  it('runs the checkout flow through search, health, hold, confirmation, retrieval and release', async () => {
    expect((await client().get('/health')).body).toEqual({ status: 'ok' });
    expect((await client().get('/health/ready')).body).toEqual({
      status: 'ok',
    });
    if (compiled) {
      const preflight = await client()
        .options('/graphql')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    }
    expect((await search()).data.searchHotels).toEqual({
      total: 1,
      dateAware: true,
    });
    expect((await availability()).data.checkRoomAvailability.available).toBe(
      true,
    );
    const held = await hold();
    expect(held.errors).toBeUndefined();
    const booking = held.data.createBookingHold;
    expect((await availability()).data.checkRoomAvailability.isDemo).toBe(true);
    expect(booking).toMatchObject({
      isDemo: true,
      bookingStatus: 'HELD',
      paymentStatus: 'UNPAID',
      hotelName: '예약 호텔',
      roomTypeName: 'Fixture Suite',
      priceSnapshot: {
        currency: 'JPY',
        currencyMinorUnits: 0,
        nightlyPrice: 15000,
        totalPrice: 45000,
      },
    });
    expect(booking.bookingReference).toMatch(/^BN-[A-F0-9]{20}$/);
    expect((await search()).data.searchHotels.total).toBe(0);
    expect((await availability()).data.checkRoomAvailability.available).toBe(
      false,
    );
    expect(
      (await availability(dateAt(8), dateAt(9))).data.checkRoomAvailability
        .available,
    ).toBe(true);
    await (
      await database.getModel('RoomType', RoomTypeSchema)
    ).findByIdAndUpdate(typeId, { roomBasePrice: 19000 });
    const lookup = { bookingReference: booking.bookingReference };
    expect(
      (await operation('confirmBooking', lookup)).data.confirmBooking,
    ).toMatchObject({
      bookingStatus: 'CONFIRMED',
      paymentStatus: 'UNPAID',
      priceSnapshot: { totalPrice: 45000 },
    });
    expect(
      (await operation('confirmBooking', lookup)).data.confirmBooking._id,
    ).toBe(booking._id);
    expect((await availability()).data.checkRoomAvailability.available).toBe(
      false,
    );
    expect(
      (await operation('getMyBooking', lookup, user, 'ja-JP')).data
        .getMyBooking,
    ).toMatchObject({ hotelName: '予約ホテル', roomTypeName: 'スイート' });
    expect(
      (await operation('getMyBooking', lookup, user, 'ru')).data.getMyBooking
        .hotelName,
    ).toBe('Reservation Fixture');
    const cancel = await operation('cancelBooking', {
      ...lookup,
      reason: 'Demo cancellation',
    });
    expect(cancel.data.cancelBooking.bookingStatus).toBe('CANCELLED');
    expect(
      (await operation('cancelBooking', { ...lookup, reason: 'Retry' })).data
        .cancelBooking.cancelledAt,
    ).toBe(cancel.data.cancelBooking.cancelledAt);
    expect(code(await operation('confirmBooking', lookup))).toBe(
      'BOOKING_INVALID_TRANSITION',
    );
    expect((await availability()).data.checkRoomAvailability.available).toBe(
      true,
    );
    expect(await (await store.occupancy()).countDocuments()).toBe(0);
  });

  it('excludes legacy inventory from a demo room type in search and checkout', async () => {
    const rooms = await database.getModel('Room', RoomSchema);
    const legacy = await rooms.create({
      hotelId,
      roomTypeId: typeId,
      roomNumber: 'LEGACY-FIXTURE',
    });
    try {
      expect((await hold()).data.createBookingHold.isDemo).toBe(true);
      expect((await search()).data.searchHotels.total).toBe(0);
      expect((await availability()).data.checkRoomAvailability).toEqual({
        available: false,
        isDemo: true,
      });
      expect(code(await hold())).toBe('BOOKING_UNAVAILABLE');
    } finally {
      await rooms.deleteOne({ _id: legacy._id });
    }
  });

  it('enforces role, ownership, validation, price agreement, and private field boundaries', async () => {
    expect(code(await hold(holdInput(), null))).toBe('UNAUTHENTICATED');
    const badGuest = holdInput({
      guestInformation: {
        firstName: '!',
        lastName: 'Fixture',
        email: 'bad',
        phone: '123',
      },
    });
    expect(code(await hold(badGuest))).toBe('BAD_USER_INPUT');
    expect(code(await hold(holdInput({ expectedNightlyPrice: 100 })))).toBe(
      'BOOKING_PRICE_CHANGED',
    );
    expect(code(await hold(holdInput({ adults: 3 })))).toBe('BOOKING_CAPACITY');
    const { _id: id } = (await hold()).data.createBookingHold;
    expect(code(await operation('getMyBooking', { id }, other))).toBe(
      'NOT_FOUND',
    );
    expect(code(await operation('getBookingByAdmin', { id }, user))).toBe(
      'FORBIDDEN',
    );
    expect(
      (await operation('getBookingByAdmin', { id }, admin)).data
        .getBookingByAdmin._id,
    ).toBe(id);
    expect(
      (await operation('getMyHotelBooking', { id }, manager)).data
        .getMyHotelBooking._id,
    ).toBe(id);
    const page = await gql(
      'query($input:ManagedBookingListInput!){getAllBookingsByAdmin(input:$input){total items{_id}}}',
      {
        input: { status: 'HELD', hotelId, currency: 'JPY', checkIn: dateAt(5) },
      },
      admin,
    );
    expect(page.data.getAllBookingsByAdmin.total).toBe(1);
    expect(code(await operation('completeBookingByAdmin', { id }, admin))).toBe(
      'BOOKING_INVALID_TRANSITION',
    );
    const privateField = await gql(
      'query($input:BookingLookupInput!){getMyBooking(input:$input){allocatedRoomIds}}',
      { input: { id } },
      user,
    );
    expect(code(privateField)).toBe('GRAPHQL_VALIDATION_FAILED');
  });

  it('deduplicates simultaneous retries and rejects a changed fingerprint', async () => {
    const input = holdInput();
    const result = await Promise.all([hold(input), hold(input), hold(input)]);
    expect(result.map(code)).toEqual([undefined, undefined, undefined]);
    expect(
      new Set(result.map((row) => row.data.createBookingHold._id)).size,
    ).toBe(1);
    expect(await (await store.bookings()).countDocuments()).toBe(1);
    expect(await (await store.occupancy()).countDocuments()).toBe(3);
    expect(code(await hold({ ...input, checkOut: dateAt(9) }))).toBe(
      'BOOKING_IDEMPOTENCY_CONFLICT',
    );
  });

  it('prevents double booking when overlapping requests race for the final room', async () => {
    const result = await Promise.all([
      hold(),
      hold(holdInput({ checkIn: dateAt(7), checkOut: dateAt(10) }), other),
    ]);
    expect(result.filter((row) => !row.errors)).toHaveLength(1);
    expect(result.map(code)).toContain('BOOKING_UNAVAILABLE');
    expect(await (await store.occupancy()).countDocuments()).toBe(3);
    const booking = await (await store.bookings()).findOne().orFail();
    await expect(
      (await store.bookings()).collection.insertOne({
        ...booking.toObject(),
        _id: undefined,
        idempotencyKey: 'unique-fixture-duplicate-reference',
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('allocates multiple rooms across all nights and leaves no partial allocation on failure', async () => {
    const input = holdInput({ rooms: 2, adults: 2 });
    expect(code(await hold(input))).toBe('BOOKING_UNAVAILABLE');
    expect(await (await store.occupancy()).countDocuments()).toBe(0);
    const rooms = await database.getModel('Room', RoomSchema);
    await rooms.findByIdAndUpdate(secondRoomId, { roomStatus: 'ACTIVE' });
    const result = await hold(input);
    expect(code(result)).toBeUndefined();
    expect(result.data.createBookingHold.priceSnapshot).toMatchObject({
      totalPrice: 90000,
      numberOfRooms: 2,
    });
    const occupancy = await store.occupancy();
    expect(await occupancy.countDocuments()).toBe(6);
    expect(await occupancy.distinct('roomId')).toHaveLength(2);
  });

  // The injected failure uses the Nest app in this process.
  it.skipIf(compiled)(
    'rolls back a booking insert when the occupancy write fails',
    async () => {
      const occupancy = await store.occupancy();
      const fail = vi
        .spyOn(occupancy, 'insertMany')
        .mockRejectedValueOnce(new Error('Synthetic insert failure'));
      try {
        expect(code(await hold())).toBe('INTERNAL_SERVER_ERROR');
        expect(await (await store.bookings()).countDocuments()).toBe(0);
        expect(await occupancy.countDocuments()).toBe(0);
      } finally {
        fail.mockRestore();
      }
      expect(code(await hold())).toBeUndefined();
    },
  );

  it('ignores expired holds, reclaims their nights and keeps lifecycle cleanup idempotent', async () => {
    const held = (await hold()).data.createBookingHold;
    const old = new Date(Date.now() - 1000);
    const bookings = await store.bookings();
    const occupancy = await store.occupancy();
    const first = await bookings.findById(held._id).orFail();
    await bookings.collection.updateOne(
      { _id: first._id },
      { $set: { holdExpiresAt: old } },
    );
    await occupancy.updateMany(
      { bookingId: first._id },
      { holdExpiresAt: old },
    );
    expect((await search()).data.searchHotels.total).toBe(1);
    expect(
      (await operation('getMyBooking', { id: held._id })).data.getMyBooking
        .bookingStatus,
    ).toBe('EXPIRED');
    const reclaimed = await hold(holdInput(), other);
    expect(code(reclaimed)).toBeUndefined();
    expect((await bookings.findById(first._id)).bookingStatus).toBe('EXPIRED');
    expect(code(await operation('confirmBooking', { id: held._id }))).toBe(
      'BOOKING_HOLD_EXPIRED',
    );
    expect(await app!.get(BookingService).cleanupExpired()).toBe(0);
    expect(await occupancy.countDocuments()).toBe(3);
  });

  it('cannot confirm an expired hold while bounded cleanup is running', async () => {
    const booking = (await hold()).data.createBookingHold;
    const existing = await (
      await store.bookings()
    )
      .findById(booking._id)
      .orFail();
    const old = new Date(Date.now() - 1000);
    await (
      await store.bookings()
    ).collection.updateOne(
      { _id: existing._id },
      { $set: { holdExpiresAt: old } },
    );
    await (
      await store.occupancy()
    ).updateMany({ bookingId: existing._id }, { holdExpiresAt: old });
    const [confirm] = await Promise.all([
      operation('confirmBooking', { id: booking._id }),
      app!.get(BookingService).cleanupExpired(),
    ]);
    expect(code(confirm)).toBe('BOOKING_HOLD_EXPIRED');
    expect(await (await store.occupancy()).countDocuments()).toBe(0);
  });

  it('serializes cancellation and confirmation and releases inventory once', async () => {
    const booking = (await hold()).data.createBookingHold;
    const [confirm, cancel] = await Promise.all([
      operation('confirmBooking', { id: booking._id }),
      operation('cancelBooking', { id: booking._id }),
    ]);
    expect(code(cancel)).toBeUndefined();
    expect([undefined, 'BOOKING_INVALID_TRANSITION']).toContain(code(confirm));
    expect(
      (await operation('getMyBooking', { id: booking._id })).data.getMyBooking
        .bookingStatus,
    ).toBe('CANCELLED');
    expect(await (await store.occupancy()).countDocuments()).toBe(0);
  });

  it('protects existing holds from concurrent operational status changes', async () => {
    const [created, changed] = await Promise.all([
      hold(),
      gql(
        'mutation($id:ID!){updateRoomStatusByAdmin(id:$id,status:MAINTENANCE){roomStatus}}',
        { id: roomId },
        admin,
      ),
    ]);
    if (created.errors) {
      expect(code(created)).toBe('BOOKING_UNAVAILABLE');
      expect(code(changed)).toBeUndefined();
      expect(await (await store.occupancy()).countDocuments()).toBe(0);
    } else {
      expect(code(changed)).toBe('CONFLICT');
      expect(await (await store.occupancy()).countDocuments()).toBe(3);
    }
  });

  it('limits simultaneous active holds even across disjoint dates', async () => {
    const result = await Promise.all(
      [0, 4, 8, 12].map((offset) =>
        hold(
          holdInput({
            checkIn: dateAt(5 + offset),
            checkOut: dateAt(8 + offset),
          }),
        ),
      ),
    );
    expect(result.filter((row) => !row.errors)).toHaveLength(3);
    expect(result.map(code)).toContain('BOOKING_HOLD_LIMIT');
    expect(await (await store.occupancy()).countDocuments()).toBe(9);
  });

  it('protects the booking timezone and supports authorized admin cancellation', async () => {
    const held = (await hold()).data.createBookingHold;
    const timezoneMutation =
      'mutation($id:ID!) { updateCity(id:$id,input:{cityTimezone:"Asia/Seoul"}) { cityTimezone } }';
    expect(code(await gql(timezoneMutation, { id: cityId }, admin))).toBe(
      'CONFLICT',
    );
    expect(
      (
        await operation(
          'cancelBookingByAdmin',
          { id: held._id, reason: 'Demo admin cancellation' },
          admin,
        )
      ).data.cancelBookingByAdmin.bookingStatus,
    ).toBe('CANCELLED');
    expect((await availability()).data.checkRoomAvailability.available).toBe(
      true,
    );
    expect(
      (await gql(timezoneMutation, { id: cityId }, admin)).data.updateCity
        .cityTimezone,
    ).toBe('Asia/Seoul');
    await (
      await database.getModel('City', CitySchema)
    ).findByIdAndUpdate(cityId, { cityTimezone: 'Asia/Tokyo' });
  });

  it('revalidates manager assignment when completing an eligible booking', async () => {
    const held = (await hold()).data.createBookingHold;
    expect(
      code(await operation('confirmBooking', { id: held._id })),
    ).toBeUndefined();
    const bookings = await store.bookings();
    const row = await bookings.findById(held._id).orFail();
    await bookings.collection.updateOne(
      { _id: row._id },
      { $set: { checkIn: dateAt(-3), checkOut: dateAt(-1) } },
    );
    const [completion, reassignment] = await Promise.all([
      operation('completeMyHotelBooking', { id: held._id }, manager),
      gql(
        'mutation($id:ID!,$member:ID!){assignHotelManager(id:$id,managerId:$member){_id}}',
        { id: hotelId, member: otherManagerId },
        admin,
      ),
    ]);
    if (code(reassignment) === 'CONFLICT') {
      const retry = await gql(
        'mutation($id:ID!,$member:ID!){assignHotelManager(id:$id,managerId:$member){_id}}',
        { id: hotelId, member: otherManagerId },
        admin,
      );
      expect(code(retry)).toBeUndefined();
    } else {
      expect(code(reassignment)).toBeUndefined();
    }
    expect([undefined, 'NOT_FOUND']).toContain(code(completion));
    expect(
      code(await operation('getMyHotelBooking', { id: held._id }, manager)),
    ).toBe('NOT_FOUND');
    const completed = await operation(
      'completeBookingByAdmin',
      { id: held._id },
      admin,
    );
    expect(completed.data.completeBookingByAdmin.bookingStatus).toBe(
      'COMPLETED',
    );
    const history = await gql(
      'query($input:BookingListInput!){getMyBookings(input:$input){total items{_id}}}',
      { input: { period: 'PAST', status: 'COMPLETED', sort: 'CHECK_IN_ASC' } },
      user,
    );
    expect(history.data.getMyBookings).toMatchObject({
      total: 1,
      items: [{ _id: held._id }],
    });
    expect(code(await operation('cancelBooking', { id: held._id }))).toBe(
      'BOOKING_INVALID_TRANSITION',
    );
  });
});
