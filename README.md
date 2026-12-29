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

## Destinations and categories

`CountryModule` owns countries and their ISO 3166-1 alpha-2 codes and ISO 4217 currency codes. `CityModule` links cities to countries by MongoDB ObjectId and verifies that the parent exists before writing. `CategoryModule` maintains independent category records with an editable display order. MongoDB enforces unique country codes and country and category slugs, case-insensitive category names, and city slugs scoped to their country.

Slugs are generated at creation and stay stable after renaming. Country codes and city parent IDs are also fixed at creation. Images and descriptions are optional and can be cleared with `null`. City coordinates must fall within the latitude and longitude bounds, and time zones must be valid IANA identifiers.

Public queries only return `ACTIVE` records. City queries also require an active country. Archiving sets a record to `ARCHIVED` without deleting it. Editing an archived record requires restoring it first. Restoring sets the requested record to `ACTIVE`. Country archival and restore leave city records and statuses intact, so a city that was independently inactive or archived stays hidden after its country is restored.

### GraphQL

| Access        | Operations                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| Public        | `getCountries`, `getCountry`, `getCities`, `getCity`, `getCategories`, `getFeaturedCountries`, `getFeaturedCities` |
| Administrator | `createCountry`, `updateCountry`, `archiveCountry`, `restoreCountry`, `getAllCountriesByAdmin`                     |
| Administrator | `createCity`, `updateCity`, `archiveCity`, `restoreCity`, `getAllCitiesByAdmin`                                    |
| Administrator | `createCategory`, `updateCategory`, `archiveCategory`, `restoreCategory`, `getAllCategoriesByAdmin`                |

All list operations return `items`, `total`, `page`, and `pageSize`. Pages start at 1, with 20 results by default and a maximum of 50 per page. Search is case-insensitive and treats punctuation literally. Sort by `NAME_ASC`, `NAME_DESC`, or `NEWEST`. Categories use ascending `categoryOrder` by default. Country and city lists support a `featured` filter, city lists accept `countryId`, and admin lists accept `status`. The dedicated featured queries always filter for featured records.

```graphql
query Explore {
  getCountry(slug: "south-korea") {
    _id
    countryName
    countryCurrency
  }
  getCity(countrySlug: "south-korea", citySlug: "seoul") {
    cityName
    cityTimezone
  }
  getCities(input: { search: "seoul", page: 1, pageSize: 10, sort: NAME_ASC }) {
    total
    items {
      _id
      countryId
      cityName
      citySlug
    }
  }
  getCategories {
    items {
      categoryName
      categoryOrder
    }
  }
}

mutation CreateCountry {
  createCountry(
    input: { countryName: "Canada", countryCode: "CA", countryCurrency: "CAD" }
  ) {
    _id
    countrySlug
  }
}

query ArchivedCountries {
  getAllCountriesByAdmin(input: { status: ARCHIVED }) {
    total
    items {
      _id
      countryName
      countryStatus
    }
  }
}
```

Send an administrator access token in the `Authorization` header for administrative operations. `USER` and `MANAGER` tokens cannot manage the catalog.

### Destination seed

With the intended MongoDB configured, run:

```sh
npm run seed:destinations
```

The seed supplies 8 countries, 23 cities, and 6 categories. It matches countries by code, cities by country and slug, and categories by slug or name. Reruns insert missing records and preserve existing fields and timestamps. The seed leaves image fields empty. City coordinates and time zones are sourced from the [GeoNames gazetteer](https://www.geonames.org/export/) (CC BY 4.0) and checked against the [IANA Time Zone Database](https://www.iana.org/time-zones). Country and currency codes follow [ISO 3166-1](https://www.iso.org/iso-3166-country-codes.html) and the [SIX ISO 4217 register](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html).

## Hotel and amenity management

`HotelModule` owns hotel records and references the country, city, category, assigned manager, and amenities by MongoDB ObjectId. The city must belong to the selected country. GeoJSON locations use `Point` with `[longitude, latitude]` coordinates and a MongoDB `2dsphere` index. Check-in and check-out are local `HH:MM` values. The API resolves `hotelTimezone` from the city's current IANA time zone.

`AmenityModule` owns ordered, reusable amenity records with unique slugs and case-insensitive names. Administrators can activate or deactivate an amenity, archive it, and restore it. Archiving keeps references intact. Public hotel responses and amenity filters include only active amenities.

Hotels start as `DRAFT`. Publishing from `DRAFT` or `INACTIVE` requires an active country, city and category, valid active amenities, and an active `MANAGER` if one is assigned. A publishable hotel has a name, 1–5 stars, description, address, location, check-in and check-out times, and one cover image. Administrators can deactivate an active hotel or archive a draft, active, or inactive hotel. Restoring an archived hotel returns it to `DRAFT`. Archived records are retained. An active hotel is hidden immediately when its country, city, or category becomes inactive or archived.

Images are supplied as metadata. Each entry has an HTTPS URL, alternative text, sort order, and an `isCover` flag. Galleries accept up to 20 unique URLs and one cover. Supply URLs only for images you have permission to use. BookNest does not fetch or upload images in this phase. Policies are optional structured text. Sending `hotelPolicies` replaces the current policy object.

| Access        | Operations                                                                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public        | `getHotels`, `getHotel`, `getFeaturedHotels`, `getHotelsByCountry`, `getHotelsByCity`, `getHotelsByCategory`, `getAmenities`                                                                 |
| Administrator | `createHotel`, `updateHotelByAdmin`, `publishHotel`, `deactivateHotel`, `archiveHotel`, `restoreHotel`, `assignHotelManager`, `removeHotelManager`, `getAllHotelsByAdmin`, `getHotelByAdmin` |
| Administrator | `createAmenity`, `updateAmenity`, `archiveAmenity`, `restoreAmenity`, `getAllAmenitiesByAdmin`                                                                                               |
| Manager       | `getMyHotels`, `updateMyHotel`                                                                                                                                                               |

Managers can list assigned hotels and edit their description, image gallery, amenities, and policies. Hotel ownership is checked again in the database update. Administrator operations control assignment, status, featured flag, and the rest of the protected fields. Public responses omit manager identifiers.

Hotel lists use the same pagination shape and 50-item cap as destinations. They support literal text search, exact star filters, country, city, category and featured filters, and an `amenityIds` filter that requires all selected amenities. Sort by newest, name, or stars. Administrator and manager lists also support status filtering.

```graphql
query BrowseHotels($cityId: ID!, $input: HotelListInput!) {
  getHotelsByCity(cityId: $cityId, input: $input) {
    page
    pageSize
    total
    items {
      hotelName
      hotelSlug
      hotelStars
      hotelAmenities
      hotelTimezone
      hotelImages {
        url
        alt
        isCover
      }
    }
  }
}

mutation CreateDraft($input: CreateHotelInput!) {
  createHotel(input: $input) {
    _id
    hotelSlug
    hotelStatus
  }
}

mutation EditAssignedHotel($id: ID!, $input: UpdateMyHotelInput!) {
  updateMyHotel(id: $id, input: $input) {
    _id
    hotelDescription
  }
}
```

Use an administrator access token for `createHotel` and an assigned manager's token for `updateMyHotel`. For example, hotel list variables can include `input: { search: "hotel", stars: 5, sort: STARS_DESC, pageSize: 20 }` in GraphQL input syntax.

To insert the twelve starter amenities, run:

```sh
npm run seed:amenities
```

The seed inserts missing amenities by slug or name and preserves existing fields, statuses, and timestamps. Hotel fixtures exist only in the isolated hotel test suite.

## Room types and physical inventory

A room type belongs to one hotel. Its generated slug is unique within that hotel and survives renaming. It stores capacity, beds, base pricing, images, and amenity references. A physical room belongs to a hotel and a room type at that same hotel. Physical room numbers are normalized for case, Unicode width, and whitespace before the per-hotel uniqueness check. The floor is optional text, such as `B1`. A physical room can move to another room type at the same hotel.

Capacity is independent of the bed count. Each bed type appears at most once with a positive integer quantity. Adult capacity must be at least one. The total capacity must accommodate the maximum adult count and the maximum child count with at least one adult. It cannot exceed the adult and child limits combined. A search for adults and children checks both individual limits and their combined count.

`roomBasePrice` is a positive safe integer in the minor units of `roomCurrency`. In GraphQL, `MinorUnitAmount` accepts numeric integers up to `9007199254740991`. The API returns the integer, the ISO 4217 currency, and its `roomCurrencyMinorUnits` exponent. For example, a value of `1500` means ¥1,500 in JPY, $15.00 in USD, or 1.500 KWD. A new room type defaults to the hotel's current country currency. Changing a stored currency requires an explicit replacement amount. Price sorting requires a currency filter. Currency precision follows the [SIX ISO 4217 register](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html).

Room types begin as `DRAFT`. Only an administrator can publish a draft or inactive type, deactivate an active type, archive it, or restore it to draft. Publication requires completed details, validated capacity and pricing, one HTTPS cover image, active referenced amenities, a public parent hotel, and at least one `ACTIVE` physical room. Public results hide room types when their hotel, country, city, or category is hidden, or when no active physical room remains. Public results also filter out inactive amenities.

Physical rooms begin as `ACTIVE` and can move between `ACTIVE`, `MAINTENANCE`, and `OUT_OF_SERVICE`. Archiving is terminal, and archived records continue to reserve their room numbers. The private inventory summary is calculated from physical room records and includes the total plus a count for each status. Managers can edit room details, images, amenities, capacity, pricing, and physical rooms only for their assigned hotels. Room and room type writes verify ownership in the same MongoDB transaction as the inventory change. MongoDB Atlas or a local replica set is required for these writes.

| Access        | Operations                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public        | `getRoomTypesByHotel`, `getRoomType`                                                                                                                                     |
| Administrator | `createRoomType`, `updateRoomTypeByAdmin`, `publishRoomType`, `deactivateRoomType`, `archiveRoomType`, `restoreRoomType`, `getAllRoomTypesByAdmin`, `getRoomTypeByAdmin` |
| Administrator | `createRoom`, `updateRoomByAdmin`, `updateRoomStatusByAdmin`, `getAllRoomsByAdmin`                                                                                       |
| Manager       | `getMyRoomTypes`, `createMyRoomType`, `updateMyRoomType`, `getMyRooms`, `createMyRoom`, `updateMyRoom`, `updateMyRoomStatus`                                             |

The public API accepts hotel and room type slugs. Lists support search, a maximum of 50 items per page, capacity and amenity filters, and name or price sorting. A price sort needs an explicit `currency`. Private lists also support hotel and status filters. Public room types expose no physical room identifiers, room numbers or inventory totals.

```graphql
query BrowseRoomTypes($hotelSlug: String!) {
  getRoomTypesByHotel(
    hotelSlug: $hotelSlug
    input: {
      adults: 2
      children: 1
      currency: "JPY"
      sort: PRICE_ASC
      pageSize: 10
    }
  ) {
    total
    items {
      roomTypeSlug
      roomMaxGuests
      roomBasePrice
      roomCurrency
      roomCurrencyMinorUnits
    }
  }
}

mutation AddPhysicalRoom($input: CreateRoomInput!) {
  createRoom(input: $input) {
    _id
    roomNumber
    roomStatus
  }
}

query AssignedInventory($hotelId: ID!) {
  getMyRoomTypes(input: { hotelId: $hotelId }) {
    items {
      roomTypeSlug
      inventory {
        total
        active
        maintenance
        outOfService
        archived
      }
    }
  }
}
```

Inventory counts describe operational stock. Date-based availability will require a separate reservation model keyed by room and stay date, with transactional claims and a price snapshot for each booking. Phase 05 ships no real room fixtures or date-based inventory writes.

## Catalog localization

BookNest supports English (`en`, the default), Uzbek (`uz`), Korean (`ko`), Russian (`ru`), and Japanese (`ja`). On public catalog queries, `Accept-Language` selects the highest-weight supported language. Regional tags such as `en-US`, `ko-KR`, and `uz-UZ` use their base language. An unsupported explicit header selects English. With the header omitted, a valid bearer session can supply the member's saved preference, otherwise the API uses English. This selection is scoped to the request.

```sh
curl http://localhost:7005/graphql -H 'Content-Type: application/json' \
  -H 'Accept-Language: ko' -d '{"query":"query($slug:String!){getCountry(slug:$slug){countryName countryDescription}}","variables":{"slug":"japan"}}'

curl http://localhost:7005/graphql -H 'Content-Type: application/json' \
  -H 'Accept-Language: uz' -d '{"query":"{ getAmenities { items { amenityName } } }"}'
```

Countries, cities, categories, amenities, hotels, and room types have optional `translations.<locale>` objects. Each translated name or description is selected independently. Missing or cleared text falls back to the original English field. Hotels also localize each policy independently. Official hotel names stay canonical unless an administrator provides a localized display name. Existing name and description fields are still strings, and slugs remain stable in every language.

Management operations return canonical text and can select the full translation tree. For example, an administrator can run:

```graphql
mutation TranslateCountry($id: ID!) {
  updateCountry(
    id: $id
    input: {
      translations: {
        ko: { description: "새로운 설명" }
        uz: { name: "Yaponiya" }
      }
    }
  ) {
    countryName
    translations {
      ko {
        name
        description
      }
      uz {
        name
      }
    }
  }
}
```

Provide only the languages and fields to edit. An explicit `null` clears an individual field and prevents the seed from restoring it. Other fields and languages stay intact. Allowed keys are `name` and `description`. Hotel entries also accept `cancellationPolicy`, `childPolicy`, `petPolicy`, `smokingPolicy`, and `additionalInformation`. Assigned hotel managers can translate descriptions and policies and can translate the names and descriptions of their assigned hotels' room types. Administrator operations retain control of hotel names and protected fields. Members can set their own `memberPreferredLanguage` with `updateMember(input: { memberPreferredLanguage: uz })`.

Catalog search matches the selected language's name and the existing English search fields. Matching remains literal and case-insensitive, with composed and decomposed Unicode supported. Current sort orders, filters, pagination, and visibility rules still apply.

For a future Next.js client, configure the same locales in [next-intl](https://next-intl.dev/docs/routing/configuration) and send the active UI locale as `Accept-Language`. Use GraphQL `extensions.code` values such as `BAD_USER_INPUT`, `UNAUTHENTICATED`, and `FORBIDDEN` to select messages in the frontend's own locale dictionaries. Avoid relying on the English message text for application logic. The API sends the selected language in `Content-Language`.

### Localized seeds and migration

The destination and amenity seeds include localized text for 8 countries, 23 cities, 6 categories, and 12 amenities. Canonical English is supplied by the original seed fields. A rerun fills missing fields while preserving editor-supplied values and timestamps. If the canonical text was changed, the seed skips its missing translations so it does not introduce translations of stale copy.

```sh
npm run migrate:localization -- --dry-run
```

The default migration mode is read-only. It reports expected and matched records, fields already present, fields skipped because the canonical text changed, and fields it would fill. It creates no collections or indexes. After explicit approval for the target database, `npm run migrate:localization -- --apply` fills eligible missing fields on existing records. The normal `seed:destinations` and `seed:amenities` commands can also insert missing catalog records and therefore write to the configured database. Run tests and preview migrations against isolated MongoDB first.

## Verification

```sh
npm run lint
npm test
npm run test:e2e
npm run build
npm audit
```

The auth, catalog, hotel, room, and localization e2e suites each use a separate temporary MongoDB instance with generated JWT secrets, then stop the instance. The room and localization suites start replica sets to exercise real transactions. The first run may download MongoDB 8.0.18. The suites require local loopback access and run against their own temporary databases.
