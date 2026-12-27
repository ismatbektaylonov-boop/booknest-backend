import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PasswordService } from '../src/auth/password.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { seedAdmin } from '../src/member/admin-seed.js';
import { MemberService } from '../src/member/member.service.js';
import { SessionSchema } from '../src/session/session.service.js';

const signupMutation =
  'mutation($input: SignupInput!) { signup(input: $input) { accessToken refreshToken } }';
const loginMutation =
  'mutation($input: LoginInput!) { login(input: $input) { accessToken refreshToken } }';
const refreshMutation =
  'mutation { refreshToken { accessToken refreshToken } }';
const meQuery =
  '{ getMe { _id memberEmail memberNick memberRole memberStatus memberBookings memberReviews memberFavorites } }';
const password = 'fixture-original-password';
const newPassword = 'fixture-replacement-password';

interface Pair {
  accessToken: string;
  refreshToken: string;
}

describe('Member authentication (isolated MongoDB)', () => {
  let mongo: MongoMemoryServer | undefined;
  let app: INestApplication<App> | undefined;
  let adminToken: string;

  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    token?: string,
  ) {
    const req = request(app!.getHttpServer())
      .post('/graphql')
      .set('User-Agent', 'BookNest test device');
    if (token) req.set('Authorization', `Bearer ${token}`);
    return (await req.send({ query, variables })).body;
  }

  function credentials(memberEmail: string, memberPassword = password) {
    return { memberEmail, memberPassword };
  }

  async function signup(email: string): Promise<Pair> {
    const body = await gql(signupMutation, {
      input: { ...credentials(email), memberNick: 'Test Guest' },
    });
    expect(body.errors).toBeUndefined();
    return body.data.signup;
  }

  async function login(email: string, secret = password): Promise<Pair> {
    const body = await gql(loginMutation, {
      input: credentials(email, secret),
    });
    expect(body.errors).toBeUndefined();
    return body.data.login;
  }

  function expectCode(
    body: { errors?: Array<{ extensions: { code: string }; message: string }> },
    code: string,
  ) {
    expect(body.errors?.[0]?.extensions.code).toBe(code);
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
    await request(app.getHttpServer()).get('/health/ready').expect(200);
    const members = app.get(MemberService);
    const passwords = app.get(PasswordService);
    expect(
      await seedAdmin(
        members,
        passwords,
        'admin@example.test',
        password,
        'Administrator',
      ),
    ).toBe(true);
    expect(
      await seedAdmin(
        members,
        passwords,
        'ADMIN@example.test',
        newPassword,
        'New Name',
      ),
    ).toBe(false);
    adminToken = (await login('admin@example.test')).accessToken;
  }, 120_000);

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      await mongo?.stop();
      vi.unstubAllEnvs();
    }
  });

  it('registers a normalized USER, sets default counters, and rejects duplicates and privileged registration', async () => {
    const pair = await signup('  Guest@EXAMPLE.test ');
    const profile = await gql(meQuery, {}, pair.accessToken);
    expect(profile.data.getMe).toMatchObject({
      memberEmail: 'guest@example.test',
      memberRole: 'USER',
      memberStatus: 'ACTIVE',
      memberBookings: 0,
      memberReviews: 0,
      memberFavorites: 0,
    });
    const input = { ...credentials('guest@example.test'), memberNick: 'Guest' };
    expectCode(await gql(signupMutation, { input }), 'CONFLICT');
    for (const memberRole of ['ADMIN', 'MANAGER']) {
      expectCode(
        await gql(signupMutation, { input: { ...input, memberRole } }),
        'BAD_USER_INPUT',
      );
    }
    expectCode(
      await gql(signupMutation, {
        input: { ...input, memberPassword: 'short' },
      }),
      'BAD_USER_INPUT',
    );
  });

  it('checks login and makes unknown email and wrong password return the same error', async () => {
    const { accessToken } = await login('Guest@example.test');
    expect(
      (await gql('{ getMe { lastLoginAt } }', {}, accessToken)).data.getMe
        .lastLoginAt,
    ).toBeTruthy();
    const wrong = await gql(loginMutation, {
      input: credentials('Guest@example.test', 'incorrect'),
    });
    const unknown = await gql(loginMutation, {
      input: credentials('unknown@example.test'),
    });
    expectCode(wrong, 'UNAUTHENTICATED');
    expect(wrong.errors).toEqual(unknown.errors);
  });

  it('requires an authenticated session and keeps profile updates limited to profile fields', async () => {
    expectCode(await gql(meQuery), 'UNAUTHENTICATED');
    const { accessToken } = await login('guest@example.test');
    const query =
      'mutation($input: UpdateMemberInput!) { updateMember(input: $input) { memberNick memberCountry } }';
    const body = await gql(
      query,
      { input: { memberNick: 'New Name', memberCountry: 'KR' } },
      accessToken,
    );
    expect(body.data.updateMember).toEqual({
      memberNick: 'New Name',
      memberCountry: 'KR',
    });
    for (const field of [
      'memberRole',
      'memberStatus',
      'memberBookings',
      'memberPassword',
      'memberEmail',
    ]) {
      expectCode(
        await gql(query, { input: { [field]: 'invalid' } }, accessToken),
        'BAD_USER_INPUT',
      );
    }
    expectCode(
      await gql(query, { input: { memberCountry: null } }, accessToken),
      'BAD_USER_INPUT',
    );
    expectCode(
      await gql('{ getAllMembers { total } }', {}, accessToken),
      'FORBIDDEN',
    );
    expectCode(
      await gql('{ getMemberById(id: "private") { _id } }', {}, accessToken),
      'FORBIDDEN',
    );
    expectCode(
      await gql(
        'mutation { updateMemberByAdmin(id: "private", input: { memberStatus: BLOCKED }) { _id } }',
        {},
        accessToken,
      ),
      'FORBIDDEN',
    );
  });

  it('rotates refresh tokens and rejects a reused token by revoking the entire session', async () => {
    const first = await login('guest@example.test');
    const rotated = (await gql(refreshMutation, {}, first.refreshToken)).data
      .refreshToken as Pair;
    expect(rotated.refreshToken).not.toBe(first.refreshToken);
    expectCode(
      await gql(refreshMutation, {}, rotated.accessToken),
      'UNAUTHENTICATED',
    );
    expectCode(await gql(meQuery, {}, rotated.refreshToken), 'UNAUTHENTICATED');
    expect(
      (await gql(meQuery, {}, rotated.accessToken)).data.getMe.memberEmail,
    ).toBe('guest@example.test');
    expectCode(
      await gql(refreshMutation, {}, first.refreshToken),
      'UNAUTHENTICATED',
    );
    expectCode(
      await gql(refreshMutation, {}, rotated.refreshToken),
      'UNAUTHENTICATED',
    );
    expectCode(await gql(meQuery, {}, rotated.accessToken), 'UNAUTHENTICATED');
  });

  it('allows one rotation across simultaneous requests and revokes the session on the other request', async () => {
    const first = await login('guest@example.test');
    const responses = await Promise.all([
      gql(refreshMutation, {}, first.refreshToken),
      gql(refreshMutation, {}, first.refreshToken),
    ]);
    const successes = responses.filter((body) => body.data?.refreshToken);
    expect(successes).toHaveLength(1);
    expectCode(
      responses.find((body) => body.errors),
      'UNAUTHENTICATED',
    );
    const pair = successes[0].data.refreshToken as Pair;
    expectCode(await gql(meQuery, {}, pair.accessToken), 'UNAUTHENTICATED');
  });

  it('returns only owned sessions and rejects cross-member revocation', async () => {
    const owner = await signup('owner@example.test');
    const stranger = await signup('stranger@example.test');
    const query = '{ getMySessions { _id userAgent } }';
    const owned = (await gql(query, {}, owner.accessToken)).data.getMySessions;
    expect(owned).toHaveLength(1);
    expect(owned[0].userAgent).toBe('BookNest test device');
    const strangers = (await gql(query, {}, stranger.accessToken)).data
      .getMySessions;
    expect(strangers).toHaveLength(1);
    expect(strangers[0]._id).not.toBe(owned[0]._id);
    const revoke = 'mutation($id: ID!) { revokeSession(id: $id) }';
    expectCode(
      await gql(revoke, { id: owned[0]._id }, stranger.accessToken),
      'NOT_FOUND',
    );
    const secondDevice = await login('owner@example.test');
    expect(
      (await gql(revoke, { id: owned[0]._id }, secondDevice.accessToken)).data
        .revokeSession,
    ).toBe(true);
    expectCode(await gql(meQuery, {}, owner.accessToken), 'UNAUTHENTICATED');
    expect(
      (await gql(meQuery, {}, secondDevice.accessToken)).data.getMe.memberEmail,
    ).toBe('owner@example.test');
  });

  it('logout revokes only the active session and logoutAll revokes the other devices', async () => {
    const one = await signup('logout@example.test');
    const two = await login('logout@example.test');
    const three = await login('logout@example.test');
    expect(
      (await gql('mutation { logout }', {}, one.accessToken)).data.logout,
    ).toBe(true);
    expectCode(await gql(meQuery, {}, one.accessToken), 'UNAUTHENTICATED');
    expectCode(
      await gql(refreshMutation, {}, one.refreshToken),
      'UNAUTHENTICATED',
    );
    expect(
      (await gql('mutation { logoutAll }', {}, two.accessToken)).data.logoutAll,
    ).toBe(true);
    expectCode(await gql(meQuery, {}, two.accessToken), 'UNAUTHENTICATED');
    expectCode(
      await gql(refreshMutation, {}, three.refreshToken),
      'UNAUTHENTICATED',
    );
  });

  it('changes passwords and invalidates existing sessions', async () => {
    const one = await signup('password@example.test');
    const two = await login('password@example.test');
    const query =
      'mutation($input: ChangePasswordInput!) { changePassword(input: $input) }';
    const body = await gql(
      query,
      { input: { currentPassword: password, newPassword } },
      one.accessToken,
    );
    expect(body.data.changePassword).toBe(true);
    expectCode(await gql(meQuery, {}, one.accessToken), 'UNAUTHENTICATED');
    expectCode(
      await gql(refreshMutation, {}, two.refreshToken),
      'UNAUTHENTICATED',
    );
    expectCode(
      await gql(loginMutation, { input: credentials('password@example.test') }),
      'UNAUTHENTICATED',
    );
    await login('password@example.test', newPassword);
  });

  it('rejects inactive accounts at login and invalidates existing access and refresh credentials', async () => {
    const pair = await signup('inactive@example.test');
    const { _id } = (await gql(meQuery, {}, pair.accessToken)).data.getMe;
    const query =
      'mutation($id: ID!, $input: AdminUpdateMemberInput!) { updateMemberByAdmin(id: $id, input: $input) { memberStatus } }';
    for (const memberStatus of ['BLOCKED', 'DELETED']) {
      expect(
        (await gql(query, { id: _id, input: { memberStatus } }, adminToken))
          .data.updateMemberByAdmin.memberStatus,
      ).toBe(memberStatus);
      expectCode(
        await gql(loginMutation, {
          input: credentials('inactive@example.test'),
        }),
        'UNAUTHENTICATED',
      );
      expectCode(await gql(meQuery, {}, pair.accessToken), 'UNAUTHENTICATED');
      expectCode(
        await gql(refreshMutation, {}, pair.refreshToken),
        'UNAUTHENTICATED',
      );
    }
  });

  it('supports admin pagination, filters, literal search, and lookups while hiding sensitive fields', async () => {
    const query =
      'query($input: MemberListInput!) { getAllMembers(input: $input) { total page pageSize items { _id memberEmail } } }';
    const input = {
      page: 2,
      pageSize: 1,
      role: 'USER',
      status: 'ACTIVE',
      search: '@example.test',
      sort: 'EMAIL',
    };
    const result = (await gql(query, { input }, adminToken)).data.getAllMembers;
    expect(result.total).toBeGreaterThan(2);
    expect(result.items).toHaveLength(1);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(1);
    expect(
      (await gql(query, { input: { ...input, search: '.*' } }, adminToken)).data
        .getAllMembers.total,
    ).toBe(0);
    expectCode(
      await gql(query, { input: { ...input, pageSize: 51 } }, adminToken),
      'BAD_USER_INPUT',
    );
    const lookup = 'query($id: ID!) { getMemberById(id: $id) { memberEmail } }';
    expect(
      (await gql(lookup, { id: result.items[0]._id }, adminToken)).data
        .getMemberById.memberEmail,
    ).toBe(result.items[0].memberEmail);
    expectCode(
      await gql('{ getMe { memberPassword } }', {}, adminToken),
      'GRAPHQL_VALIDATION_FAILED',
    );
    expectCode(
      await gql('{ getMySessions { refreshTokenHash } }', {}, adminToken),
      'GRAPHQL_VALIDATION_FAILED',
    );
    const model = await app!
      .get(DatabaseService)
      .getModel('Session', SessionSchema);
    const [stored] = await model
      .find()
      .select('+refreshTokenHash')
      .limit(1)
      .lean();
    expect(stored.refreshTokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rate limits repeated login attempts', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 16 }, () =>
        gql(loginMutation, {
          input: credentials('unknown@example.test', 'incorrect'),
        }),
      ),
    );
    expect(
      attempts.some(
        (body) => body.errors?.[0]?.extensions.code === 'TOO_MANY_REQUESTS',
      ),
    ).toBe(true);
  });
});
