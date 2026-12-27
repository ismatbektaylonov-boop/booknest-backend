# BookNest backend

NestJS modular monolith foundation for BookNest. The project uses TypeScript strict mode, ESM, Vitest and Oxlint.

## Setup

Use Node.js 22 and npm. Install dependencies with `npm install`. If npm reports an `edgesOut` installation error, use `npx --yes npm@11.6.0 install` instead. Copy `.env.example` to `.env` and supply `MONGODB_URI` from your own MongoDB deployment. Never commit credentials. Shell environment variables take precedence over `.env`.

```sh
cp .env.example .env
npm install
npm run start:dev
```

The backend listens on http://localhost:7005 and accepts browser requests from http://localhost:7006 by default. Run `npm run build` followed by `npm run start:prod` for the compiled application.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production`; GraphQL exploration is enabled only in development. |
| `PORT` | `7005` | HTTP port, an integer between 1 and 65535. |
| `CORS_ORIGIN` | `http://localhost:7006` | Allowed frontend origin. |
| `MONGODB_URI` | empty | MongoDB connection URI (`mongodb://` or `mongodb+srv://`); provide credentials securely if needed. |

ConfigModule loads and validates the environment at startup. Invalid values stop startup without printing their contents. When no MongoDB URI is supplied, the application still starts, but readiness returns 503. A configured connection uses the `BookNest` database and retries failed initial connections. Connection errors are logged without the URI.

## Endpoints

- `GET /health`: process liveness.
- `GET /health/ready`: returns 200 when MongoDB responds to a ping, otherwise 503.
- `POST /graphql`: code-first GraphQL API. For example:

```sh
curl http://localhost:7005/graphql -H 'Content-Type: application/json' -d '{"query":"{ hello }"}'
```

In development, open http://localhost:7005/graphql for schema exploration. Introspection and the explorer are disabled in test and production.

## Architecture

`src/config` validates typed settings; `src/database` owns the asynchronous Mongoose connection and lifecycle; `src/health` provides probes; `src/graphql` contains the starter resolver; `src/common` contains shared HTTP/GraphQL exception handling. `AppModule` composes these modules, the global validation pipe, and the GraphQL driver. The starter REST endpoint remains available at `/`. Structured application logs go to stdout.

## Verification

```sh
npm run lint
npm test
npm run test:e2e
npm run build
npm audit
```

The e2e tests use a mocked database readiness provider. Test actual connectivity and readiness against your own MongoDB deployment after setting `MONGODB_URI`.
