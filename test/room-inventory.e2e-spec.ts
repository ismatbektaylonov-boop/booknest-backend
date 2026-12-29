import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { HotelSchema } from '../src/hotel/hotel.schema.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import { MemberRole } from '../src/member/member.schema.js';
import { MemberService } from '../src/member/member.service.js';
import { seedAmenities } from '../src/scripts/amenity-seed.js';
import { seedDestinations } from '../src/scripts/destination-seed.js';

const fixturePassword = 'fictional-room-test-passphrase';
const image = {
  url: 'https://images.example.test/fixture',
  alt: 'Fictional room fixture',
  isCover: true,
  sortOrder: 1,
};
const completeRoom = {
  roomSize: 32.5,
  roomMaxAdults: 2,
  roomMaxChildren: 1,
  roomMaxGuests: 3,
  roomBeds: [{ bedType: 'QUEEN', quantity: 1 }],
  roomBasePrice: 15000,
  roomDescription: 'Fictional integration room',
  roomImages: [image],
};
const roomFields = '_id hotelId roomNumber roomTypeId roomStatus roomFloor';
const managedFields =
  '_id hotelId roomTypeSlug roomTypeName roomStatus roomCurrency roomCurrencyMinorUnits roomBasePrice inventory { total active maintenance outOfService archived }';
const publicLayout =
  '_id roomTypeSlug roomTypeName roomBasePrice roomCurrency roomCurrencyMinorUnits roomAmenities';

describe('room type and inventory API on an isolated MongoDB replica set', () => {
  let app: INestApplication<App> | undefined;
  let mongo: MongoMemoryReplSet | undefined;
  let admin: string;
  let user: string;
  let first: { id: string; token: string };
  let second: { id: string; token: string };
  let countryId: string;
  let cityId: string;
  let categoryId: string;
  let amenityId: string;

  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    token?: string,
  ) {
    const call = request(app!.getHttpServer()).post('/graphql');
    if (token) call.set('Authorization', `Bearer ${token}`);
    return (await call.send({ query, variables })).body;
  }

  function error(
    body: { errors?: { extensions?: { code?: string } }[] },
    code: string,
  ) {
    expect(body.errors?.[0]?.extensions?.code).toBe(code);
  }

  async function run(
    operation: string,
    inputType: string,
    input: Record<string, unknown>,
    fields: string,
    token = admin,
  ) {
    return gql(
      `mutation($input: ${inputType}!) { ${operation}(input: $input) { ${fields} } }`,
      { input },
      token,
    );
  }

  async function edit(
    operation: string,
    inputType: string,
    id: string,
    input: Record<string, unknown>,
    fields: string,
    token = admin,
  ) {
    return gql(
      `mutation($id: ID!, $input: ${inputType}!) { ${operation}(id: $id, input: $input) { ${fields} } }`,
      { id, input },
      token,
    );
  }

  const createType = (
    hotelId: string,
    name: string,
    patch: Record<string, unknown> = {},
    token = admin,
    own = false,
  ) =>
    run(
      own ? 'createMyRoomType' : 'createRoomType',
      'CreateRoomTypeInput',
      { hotelId, roomTypeName: name, ...completeRoom, ...patch },
      managedFields,
      token,
    );
  const createRoom = (
    hotelId: string,
    roomTypeId: string,
    roomNumber: string,
    token = admin,
    own = false,
  ) =>
    run(
      own ? 'createMyRoom' : 'createRoom',
      'CreateRoomInput',
      { hotelId, roomTypeId, roomNumber },
      roomFields,
      token,
    );
  const action = (
    op: string,
    id: string,
    fields = managedFields,
    token = admin,
  ) =>
    gql(`mutation($id: ID!) { ${op}(id: $id) { ${fields} } }`, { id }, token);
  const status = (id: string, status: string, token = admin, own = false) =>
    gql(
      `mutation($id: ID!, $status: RoomStatus!) { ${own ? 'updateMyRoomStatus' : 'updateRoomStatusByAdmin'}(id:$id,status:$status) { ${roomFields} } }`,
      { id, status },
      token,
    );
  const readType = (id: string) =>
    gql(
      `query($id: ID!) { getRoomTypeByAdmin(id:$id) { ${managedFields} } }`,
      { id },
      admin,
    );
  const publicType = (
    hotelSlug: string,
    roomTypeSlug: string,
    fields = publicLayout,
  ) =>
    gql(
      `query($hotelSlug:String!,$roomTypeSlug:String!){getRoomType(hotelSlug:$hotelSlug,roomTypeSlug:$roomTypeSlug){${fields}}}`,
      { hotelSlug, roomTypeSlug },
    );
  const browse = (slug: string, input: Record<string, unknown> = {}) =>
    gql(
      `query($slug:String!,$input:RoomTypeListInput!) { getRoomTypesByHotel(hotelSlug:$slug,input:$input) { total page pageSize items { ${publicLayout} } } }`,
      { slug, input },
    );

  async function login(email: string) {
    const result = await gql(
      'mutation($input: LoginInput!) { login(input:$input) { accessToken } }',
      { input: { memberEmail: email, memberPassword: fixturePassword } },
    );
    expect(result.errors).toBeUndefined();
    return result.data.login.accessToken as string;
  }

  async function assign(hotelId: string, managerId: string) {
    const assigned = await gql(
      'mutation($id:ID!,$managerId:ID!){assignHotelManager(id:$id,managerId:$managerId){managerId}}',
      { id: hotelId, managerId },
      admin,
    );
    expect(assigned.data.assignHotelManager.managerId).toBe(managerId);
  }

  async function hotel(name: string, publish = true) {
    const created = await run(
      'createHotel',
      'CreateHotelInput',
      {
        hotelName: name,
        hotelStars: 4,
        countryId,
        cityId,
        categoryId,
        hotelDescription: 'Fictional property',
        hotelAddress: '1 Fixture Street',
        hotelLocation: { type: 'Point', coordinates: [139.69171, 35.6895] },
        hotelCheckIn: '15:00',
        hotelCheckOut: '11:00',
        hotelImages: [image],
      },
      '_id hotelSlug',
    );
    expect(created.errors).toBeUndefined();
    const result = created.data.createHotel as {
      _id: string;
      hotelSlug: string;
    };
    if (publish)
      expect(
        (await action('publishHotel', result._id, 'hotelStatus')).data
          .publishHotel.hotelStatus,
      ).toBe('ACTIVE');
    return result;
  }

  async function operational(
    hotelId: string,
    name: string,
    number: string,
    patch: Record<string, unknown> = {},
  ) {
    const { data } = await createType(hotelId, name, patch);
    const type = data.createRoomType as { _id: string; roomTypeSlug: string };
    const room = await createRoom(hotelId, type._id, number);
    expect(room.errors).toBeUndefined();
    return { type, room: room.data.createRoom as { _id: string } };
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
    const database = app.get(DatabaseService);
    await database.waitForConnection();
    await Promise.all([seedDestinations(database), seedAmenities(database)]);
    const members = app.get(MemberService);
    const passwords = app.get(PasswordService);
    await seedAdmin(
      members,
      passwords,
      'admin@example.test',
      fixturePassword,
      'Administrator',
    );
    const hash = await passwords.hash(fixturePassword);
    const add = async (name: string, role: MemberRole) => {
      const email = `${name}@example.test`;
      const member = await members.create(email, name, hash, role);
      return { id: member._id, token: await login(email) };
    };
    const [adminToken, a, b, u] = await Promise.all([
      login('admin@example.test'),
      add('manager-one', MemberRole.MANAGER),
      add('manager-two', MemberRole.MANAGER),
      add('guest', MemberRole.USER),
    ]);
    admin = adminToken;
    first = a;
    second = b;
    user = u.token;
    const city = (
      await gql(
        '{ getCity(countrySlug: "japan", citySlug: "tokyo") { _id countryId } }',
      )
    ).data.getCity;
    countryId = city.countryId;
    cityId = city._id;
    categoryId = (
      await gql('{ getCategories(input: {pageSize: 1}) { items { _id } } }')
    ).data.getCategories.items[0]._id;
    amenityId = (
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

  it('creates draft room types with hotel-scoped slugs and currency defaults', async () => {
    const a = await hotel('Default Room Fixture', false);
    const b = await hotel('Other Slug Scope Fixture', false);
    const created = await createType(a._id, 'Garden Suite');
    expect(created.errors).toBeUndefined();
    expect(created.data.createRoomType).toMatchObject({
      hotelId: a._id,
      roomTypeSlug: 'garden-suite',
      roomStatus: 'DRAFT',
      roomCurrency: 'JPY',
      roomCurrencyMinorUnits: 0,
      roomBasePrice: 15000,
      inventory: { total: 0, active: 0 },
    });
    error(await createType(a._id, 'Gárden Suite'), 'CONFLICT');
    expect((await createType(b._id, 'Garden Suite')).errors).toBeUndefined();
    error(
      await createType(new Types.ObjectId().toHexString(), 'Unknown hotel'),
      'NOT_FOUND',
    );
    const roomId = created.data.createRoomType._id;
    const renamed = await edit(
      'updateRoomTypeByAdmin',
      'UpdateRoomTypeInput',
      roomId,
      { roomTypeName: 'Garden Loft' },
      managedFields,
    );
    expect(renamed.data.updateRoomTypeByAdmin).toMatchObject({
      roomTypeName: 'Garden Loft',
      roomTypeSlug: 'garden-suite',
    });
    error(
      await edit(
        'updateRoomTypeByAdmin',
        'UpdateRoomTypeInput',
        roomId,
        { roomCurrency: 'KWD' },
        managedFields,
      ),
      'BAD_USER_INPUT',
    );
    const money = await edit(
      'updateRoomTypeByAdmin',
      'UpdateRoomTypeInput',
      roomId,
      { roomCurrency: 'kwd', roomBasePrice: 50001 },
      managedFields,
    );
    expect(money.data.updateRoomTypeByAdmin).toMatchObject({
      roomCurrency: 'KWD',
      roomCurrencyMinorUnits: 3,
      roomBasePrice: 50001,
    });
    expect(
      (
        await createType(a._id, 'Large Safe Price', {
          roomBasePrice: Number.MAX_SAFE_INTEGER,
        })
      ).data.createRoomType.roomBasePrice,
    ).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('rejects invalid capacity, bed entries, prices, currencies, images, and amenities', async () => {
    const parent = await hotel('Invalid Room Inputs Fixture', false);
    for (const patch of [
      { roomMaxAdults: 0 },
      { roomMaxGuests: 4 },
      { roomMaxChildren: 3 },
      { roomSize: 0 },
      { roomBeds: [] },
      { roomBeds: [{ bedType: 'KING', quantity: 0 }] },
      {
        roomBeds: [
          { bedType: 'KING', quantity: 1 },
          { bedType: 'KING', quantity: 2 },
        ],
      },
      { roomBasePrice: 0 },
      { roomBasePrice: -1 },
      { roomBasePrice: 2.5 },
      { roomBasePrice: Number.MAX_SAFE_INTEGER + 1 },
      { roomCurrency: 'ZZZ' },
      { roomCurrency: 'XAU' },
      { roomImages: [{ ...image, url: 'http://images.example.test/http' }] },
      {
        roomImages: [
          image,
          { ...image, url: 'https://images.example.test/second' },
        ],
      },
      { roomAmenities: [new Types.ObjectId().toHexString()] },
      { roomAmenities: [amenityId, amenityId.toUpperCase()] },
    ]) {
      error(
        await createType(parent._id, 'Rejected Room Type', patch),
        'BAD_USER_INPUT',
      );
    }
  });

  it('normalizes room numbers, rejects wrong-hotel types, and derives private status counts', async () => {
    const a = await hotel('Physical Inventory Fixture');
    const b = await hotel('Other Inventory Fixture');
    const { type, room } = await operational(
      a._id,
      'Physical Suite',
      ' １０１ ',
    );
    expect(
      (await createRoom(a._id, type._id, '101')).errors[0].extensions.code,
    ).toBe('CONFLICT');
    error(await createRoom(b._id, type._id, '101'), 'BAD_USER_INPUT');
    const other = await operational(b._id, 'Other Physical Suite', '101');
    error(
      await edit(
        'updateRoomByAdmin',
        'UpdateRoomInput',
        room._id,
        { roomTypeId: other.type._id },
        roomFields,
      ),
      'BAD_USER_INPUT',
    );
    error(
      await edit(
        'updateRoomByAdmin',
        'UpdateRoomInput',
        room._id,
        { hotelId: b._id },
        roomFields,
      ),
      'BAD_USER_INPUT',
    );

    const maintenance = (await createRoom(a._id, type._id, '102')).data
      .createRoom;
    const archived = (await createRoom(a._id, type._id, '103')).data.createRoom;
    expect(
      (await status(maintenance._id, 'MAINTENANCE')).data
        .updateRoomStatusByAdmin.roomStatus,
    ).toBe('MAINTENANCE');
    expect(
      (await status(archived._id, 'ARCHIVED')).data.updateRoomStatusByAdmin
        .roomStatus,
    ).toBe('ARCHIVED');
    error(await status(archived._id, 'ACTIVE'), 'CONFLICT');
    error(await createRoom(a._id, type._id, '103'), 'CONFLICT');
    const counts = (await readType(type._id)).data.getRoomTypeByAdmin.inventory;
    expect(counts).toEqual({
      total: 3,
      active: 1,
      maintenance: 1,
      outOfService: 0,
      archived: 1,
    });

    const changed = await edit(
      'updateRoomByAdmin',
      'UpdateRoomInput',
      room._id,
      { roomNumber: '104', roomFloor: 'B1' },
      roomFields,
    );
    expect(changed.data.updateRoomByAdmin).toMatchObject({
      roomNumber: '104',
      roomFloor: 'B1',
    });
    const list = await gql(
      'query($id:ID!){getAllRoomsByAdmin(input:{hotelId:$id,status:ACTIVE,search:"104",pageSize:1}){total items{roomNumber}}}',
      { id: a._id },
      admin,
    );
    expect(list.data.getAllRoomsByAdmin).toEqual({
      total: 1,
      items: [{ roomNumber: '104' }],
    });
    const local = (await createType(a._id, 'New Assignment Type')).data
      .createRoomType;
    const reassigned = await edit(
      'updateRoomByAdmin',
      'UpdateRoomInput',
      room._id,
      { roomTypeId: local._id },
      roomFields,
    );
    expect(reassigned.data.updateRoomByAdmin.roomTypeId).toBe(local._id);
  });

  it('requires complete details, a visible hotel and active physical inventory to publish', async () => {
    const parent = await hotel('Publication Parent Fixture', false);
    const { type, room } = await operational(
      parent._id,
      'Publication Suite',
      '501',
      { roomImages: [] },
    );
    error(await action('publishRoomType', type._id), 'BAD_USER_INPUT');
    await edit(
      'updateRoomTypeByAdmin',
      'UpdateRoomTypeInput',
      type._id,
      { roomImages: [image] },
      managedFields,
    );
    error(await action('publishRoomType', type._id), 'BAD_USER_INPUT');
    await action('publishHotel', parent._id, 'hotelStatus');
    await status(room._id, 'OUT_OF_SERVICE');
    error(await action('publishRoomType', type._id), 'BAD_USER_INPUT');
    await status(room._id, 'ACTIVE');
    expect(
      (await action('publishRoomType', type._id)).data.publishRoomType
        .roomStatus,
    ).toBe('ACTIVE');
    expect(
      (await publicType(parent.hotelSlug, type.roomTypeSlug)).data.getRoomType
        ._id,
    ).toBe(type._id);
    error(
      await edit(
        'updateRoomTypeByAdmin',
        'UpdateRoomTypeInput',
        type._id,
        { roomImages: [] },
        managedFields,
      ),
      'BAD_USER_INPUT',
    );

    await status(room._id, 'MAINTENANCE');
    error(await publicType(parent.hotelSlug, type.roomTypeSlug), 'NOT_FOUND');
    await status(room._id, 'ACTIVE');
    await action('deactivateHotel', parent._id, 'hotelStatus');
    error(await publicType(parent.hotelSlug, type.roomTypeSlug), 'NOT_FOUND');
    error(await browse(parent.hotelSlug), 'NOT_FOUND');
    await action('publishHotel', parent._id, 'hotelStatus');

    expect(
      (await action('deactivateRoomType', type._id)).data.deactivateRoomType
        .roomStatus,
    ).toBe('INACTIVE');
    error(await publicType(parent.hotelSlug, type.roomTypeSlug), 'NOT_FOUND');
    expect(
      (await action('archiveRoomType', type._id)).data.archiveRoomType.inventory
        .total,
    ).toBe(1);
    error(await action('publishRoomType', type._id), 'CONFLICT');
    expect(
      (await action('restoreRoomType', type._id)).data.restoreRoomType
        .roomStatus,
    ).toBe('DRAFT');
    error(await publicType(parent.hotelSlug, type.roomTypeSlug), 'NOT_FOUND');
    expect(
      (await action('publishRoomType', type._id)).data.publishRoomType
        .roomStatus,
    ).toBe('ACTIVE');
  });

  it('enforces ownership and protected fields and removes access immediately after reassignment', async () => {
    const parent = await hotel('Managed Parent Fixture');
    await assign(parent._id, first.id);
    const own = await createType(
      parent._id,
      'Managed Suite',
      {},
      first.token,
      true,
    );
    const id = own.data.createMyRoomType._id;
    const room = (await createRoom(parent._id, id, '601', first.token, true))
      .data.createMyRoom;
    error(
      await createType(parent._id, 'Unauthorized Guest Suite', {}, user, true),
      'FORBIDDEN',
    );
    error(
      await createRoom(parent._id, id, '602', second.token, true),
      'NOT_FOUND',
    );
    error(
      await action('publishRoomType', id, managedFields, first.token),
      'FORBIDDEN',
    );
    error(
      await edit(
        'updateMyRoomType',
        'UpdateRoomTypeInput',
        id,
        { roomStatus: 'ACTIVE' },
        managedFields,
        first.token,
      ),
      'BAD_USER_INPUT',
    );
    error(
      await edit(
        'updateMyRoomType',
        'UpdateRoomTypeInput',
        id,
        { hotelId: new Types.ObjectId().toHexString() },
        managedFields,
        first.token,
      ),
      'BAD_USER_INPUT',
    );
    error(
      await edit(
        'updateMyRoom',
        'UpdateRoomInput',
        room._id,
        { roomStatus: 'ARCHIVED' },
        roomFields,
        first.token,
      ),
      'BAD_USER_INPUT',
    );
    expect(
      (await status(room._id, 'MAINTENANCE', first.token, true)).data
        .updateMyRoomStatus.roomStatus,
    ).toBe('MAINTENANCE');
    const lists =
      'query($hotel:ID!){getMyRoomTypes(input:{hotelId:$hotel}){total} getMyRooms(input:{hotelId:$hotel}){total}}';
    expect((await gql(lists, { hotel: parent._id }, first.token)).data).toEqual(
      { getMyRoomTypes: { total: 1 }, getMyRooms: { total: 1 } },
    );
    expect(
      (await gql(lists, { hotel: parent._id }, second.token)).data,
    ).toEqual({ getMyRoomTypes: { total: 0 }, getMyRooms: { total: 0 } });
    await assign(parent._id, second.id);
    expect((await gql(lists, { hotel: parent._id }, first.token)).data).toEqual(
      { getMyRoomTypes: { total: 0 }, getMyRooms: { total: 0 } },
    );
    error(
      await edit(
        'updateMyRoomType',
        'UpdateRoomTypeInput',
        id,
        { roomBasePrice: 20000 },
        managedFields,
        first.token,
      ),
      'NOT_FOUND',
    );
    error(await status(room._id, 'ACTIVE', first.token, true), 'NOT_FOUND');
    expect(
      (await status(room._id, 'ACTIVE', second.token, true)).data
        .updateMyRoomStatus.roomStatus,
    ).toBe('ACTIVE');
    expect(
      (
        await edit(
          'updateMyRoomType',
          'UpdateRoomTypeInput',
          id,
          { roomBasePrice: 21000 },
          managedFields,
          second.token,
        )
      ).data.updateMyRoomType.roomBasePrice,
    ).toBe(21000);
  });

  it('rejects an old manager write once a competing reassignment commits', async () => {
    const ownerHotel = await hotel('Concurrent Ownership Fixture', false);
    await assign(ownerHotel._id, first.id);
    const own = await createType(
      ownerHotel._id,
      'Concurrent Ownership Suite',
      {},
      first.token,
      true,
    );
    const id = own.data.createMyRoomType._id;
    const hotels = await app!
      .get(DatabaseService)
      .getModel('Hotel', HotelSchema);
    const session = await hotels.db.startSession();
    try {
      session.startTransaction();
      const reassigned = await hotels.updateOne(
        {
          _id: new Types.ObjectId(ownerHotel._id),
          managerId: new Types.ObjectId(first.id),
        },
        {
          $set: { managerId: new Types.ObjectId(second.id) },
          $inc: { revision: 1 },
        },
        { session },
      );
      expect(reassigned.modifiedCount).toBe(1);
      const lateWrite = edit(
        'updateMyRoomType',
        'UpdateRoomTypeInput',
        id,
        { roomBasePrice: 99999 },
        managedFields,
        first.token,
      );
      await session.commitTransaction();
      error(await lateWrite, 'NOT_FOUND');
      expect((await readType(id)).data.getRoomTypeByAdmin.roomBasePrice).toBe(
        completeRoom.roomBasePrice,
      );
    } finally {
      if (session.inTransaction()) await session.abortTransaction();
      await session.endSession();
    }
  });

  it('filters public lists with explicit price currency, active amenities and guest capacity', async () => {
    const parent = await hotel('Searchable Rooms Fixture');
    const one = await operational(parent._id, 'Grand Suite', '701', {
      roomBasePrice: 45000,
      roomAmenities: [amenityId],
    });
    const two = await operational(parent._id, 'Studio Suite', '702', {
      roomBasePrice: 20000,
      roomMaxChildren: 0,
      roomMaxGuests: 2,
    });
    const three = await operational(parent._id, 'USD Suite', '703', {
      roomCurrency: 'USD',
      roomBasePrice: 30000,
    });
    for (const entry of [one, two, three])
      expect(
        (await action('publishRoomType', entry.type._id)).errors,
      ).toBeUndefined();
    error(
      await browse(parent.hotelSlug, { sort: 'PRICE_ASC' }),
      'BAD_USER_INPUT',
    );
    error(await browse(parent.hotelSlug, { pageSize: 51 }), 'BAD_USER_INPUT');
    expect(
      (
        await browse(parent.hotelSlug, {
          currency: 'JPY',
          sort: 'PRICE_ASC',
          pageSize: 1,
          page: 2,
        })
      ).data.getRoomTypesByHotel,
    ).toMatchObject({
      total: 2,
      page: 2,
      pageSize: 1,
      items: [{ _id: one.type._id }],
    });
    expect(
      (
        await browse(parent.hotelSlug, {
          adults: 2,
          children: 1,
          guests: 3,
          amenityIds: [amenityId],
        })
      ).data.getRoomTypesByHotel,
    ).toMatchObject({ total: 1, items: [{ _id: one.type._id }] });
    expect(
      (await browse(parent.hotelSlug, { adults: 3, children: 1 })).data
        .getRoomTypesByHotel.total,
    ).toBe(0);
    expect(
      (await browse(parent.hotelSlug, { search: '.*' })).data
        .getRoomTypesByHotel.total,
    ).toBe(0);
    error(
      await publicType(parent.hotelSlug, one.type.roomTypeSlug, 'roomNumber'),
      'GRAPHQL_VALIDATION_FAILED',
    );
    error(
      await publicType(
        parent.hotelSlug,
        one.type.roomTypeSlug,
        'inventory { total }',
      ),
      'GRAPHQL_VALIDATION_FAILED',
    );
    const adminPage = await gql(
      'query($id:ID!){getAllRoomTypesByAdmin(input:{hotelId:$id,status:ACTIVE,search:"Suite",pageSize:1}){total items{_id inventory{active}}}}',
      { id: parent._id },
      admin,
    );
    expect(adminPage.data.getAllRoomTypesByAdmin).toMatchObject({
      total: 3,
      items: [{ inventory: { active: 1 } }],
    });

    await action('archiveAmenity', amenityId, '_id');
    expect(
      (await publicType(parent.hotelSlug, one.type.roomTypeSlug)).data
        .getRoomType.roomAmenities,
    ).toEqual([]);
    expect(
      (await browse(parent.hotelSlug, { amenityIds: [amenityId] })).data
        .getRoomTypesByHotel.total,
    ).toBe(0);
    await action('restoreAmenity', amenityId, '_id');
    await action('archiveCategory', categoryId, '_id');
    error(
      await publicType(parent.hotelSlug, one.type.roomTypeSlug),
      'NOT_FOUND',
    );
    await action('restoreCategory', categoryId, '_id');
  });

  it('rejects unauthenticated and unauthorized access to private lists and writes', async () => {
    const queries = [
      '{getAllRoomsByAdmin{total}}',
      '{getAllRoomTypesByAdmin{total}}',
      '{getMyRooms{total}}',
      '{getMyRoomTypes{total}}',
    ];
    for (const query of queries) {
      error(await gql(query), 'UNAUTHENTICATED');
      error(await gql(query, {}, user), 'FORBIDDEN');
    }
    error(await gql(queries[0], {}, first.token), 'FORBIDDEN');
    error(await gql(queries[1], {}, first.token), 'FORBIDDEN');
  });
});
