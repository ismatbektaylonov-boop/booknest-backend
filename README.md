# BookNest backend

BookNest uses NestJS, Apollo GraphQL, and MongoDB in a modular monolith. The project uses TypeScript strict mode, ESM, Vitest, Oxlint, and Prettier.

## Setup

Use Node.js 22 and npm. Copy `.env.example` to `.env` if it does not already exist. Set `MONGODB_URI` and generate a separate JWT secret for each token type by running `openssl rand -base64 32` twice. Store the results in `.env` or your deployment secret manager.

```sh
npm install
npm run start:dev
```

If installation fails with an `edgesOut` error, use `npx --yes npm@11.6.0 install`. For the compiled application, run `npm run build` and then `npm run start:prod`.

| Variable                                      | Default                 | Purpose                                                                      |
| --------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `NODE_ENV`                                    | `development`           | Development enables GraphQL introspection and the explorer.                  |
| `PORT`                                        | `7005`                  | Backend HTTP port.                                                           |
| `CORS_ORIGIN`                                 | `http://localhost:7006` | Allowed frontend origin.                                                     |
| `MONGODB_URI`                                 | Empty                   | Connection URI for MongoDB. The application selects the `BookNest` database. |
| `JWT_ACCESS_SECRET`                           | Empty                   | Independent secret for access tokens.                                        |
| `JWT_REFRESH_SECRET`                          | Empty                   | Independent secret for refresh tokens.                                       |
| `JWT_ACCESS_EXPIRES_IN`                       | `15m`                   | Fixed access token lifetime.                                                 |
| `JWT_REFRESH_EXPIRES_IN`                      | `7d`                    | Fixed refresh session lifetime.                                              |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NICK` | Empty                   | Local or deployment settings for the administrator seed command.             |

Shell environment values take precedence over `.env`. Startup requires both JWT secrets in production, when MongoDB is configured, or when either JWT secret is set. Development can run the foundation endpoints without MongoDB or secrets. In that mode `GET /health/ready` returns 503 and authentication is unavailable. Keep `.env` and any credentials out of Git.

## Architecture and security

- `src/auth` validates credentials, issues JWTs, applies GraphQL guards, and rate limits signup, login, refresh, and password changes by IP. Limits are per process. Multi-instance deployments need shared rate-limit storage and correctly configured trusted proxies.
- `src/member` stores normalized, uniquely indexed emails and Argon2id password hashes. New members are `USER` and `ACTIVE`. Only administrators can manage other members. `MANAGER` is reserved for future use. `BLOCKED` and `DELETED` accounts cannot authenticate. Profile edits accept only nickname, full name, phone, image URL, and country.
- `src/session` stores one session per sign-in with a SHA-256 digest of the current refresh token. The member and session are checked on every protected request. A refresh token is replaced atomically and keeps its original seven-day session deadline. Reusing a rotated token revokes that session, including when simultaneous calls use the same token. Clients should serialize refresh calls and sign in again after a reuse rejection.
- Logout revokes the current session. Device revocation is scoped to the requesting member. Logout from all devices and password changes advance the credential version so old tokens stop working immediately. Changing a member's status also invalidates previous sessions, including if the member is later reactivated.
- `src/config`, `src/database`, `src/health`, and `src/common` provide validated startup configuration, Mongoose connection handling, health probes, and sanitized API errors. Passwords and token hashes are absent from the GraphQL schema.

## Administrator seed

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12–128 characters), and `ADMIN_NICK` (2–40 characters) in your local environment or secret manager. Confirm that `MONGODB_URI` points to the intended database, then run:

```sh
npm run seed:admin
```

The command creates an administrator for the configured email if it is unused. An existing administrator is left intact, and an existing regular account at the address causes the command to fail. Remove the seed password from the runtime environment after provisioning.

## API

`GET /health` reports liveness. `GET /health/ready` pings MongoDB. The original `/` and `{ hello }` endpoints remain available. GraphQL requests go to `POST http://localhost:7005/graphql`. The explorer is available at the same URL in development.

| Access                     | Operations                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| Public                     | `signup`, `login`                                                                                  |
| Refresh bearer token       | `refreshToken`                                                                                     |
| Access bearer token        | `getMe`, `getMySessions`, `updateMember`, `changePassword`, `logout`, `logoutAll`, `revokeSession` |
| Administrator access token | `getAllMembers`, `getMemberById`, `updateMemberByAdmin`                                            |

Use `Authorization: Bearer <accessToken>` for protected operations. For `refreshToken`, send the current refresh token in the same header and replace both returned tokens. The administrator listing accepts page and page size (maximum 50), role, status, literal text search, and `NEWEST`, `OLDEST`, or `EMAIL` sorting.

```graphql
mutation Signup($input: SignupInput!) {
  signup(input: $input) {
    accessToken
    refreshToken
  }
}

mutation Login($input: LoginInput!) {
  login(input: $input) {
    accessToken
    refreshToken
  }
}

mutation Refresh {
  refreshToken {
    accessToken
    refreshToken
  }
}

query MyAccount {
  getMe {
    _id
    memberNick
    memberRole
  }
  getMySessions {
    _id
    userAgent
    lastUsedAt
  }
}

query ActiveMembers {
  getAllMembers(
    input: { page: 1, pageSize: 20, status: ACTIVE, sort: NEWEST }
  ) {
    total
    items {
      _id
      memberEmail
      memberStatus
    }
  }
}
```

Supply `memberEmail`, `memberPassword`, and `memberNick` in the signup variables. Login takes `memberEmail` and `memberPassword`.

## Verification

```sh
npm run lint
npm test
npm run test:e2e
npm run build
npm audit
```

The auth e2e suite starts a separate temporary MongoDB process with generated JWT secrets, tests the real indexes and GraphQL API, then stops the instance. The first run may download MongoDB 8.0.18. The suite requires local loopback access and does not use the application's MongoDB URI or data.
