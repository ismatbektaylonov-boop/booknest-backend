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
| `MAX_STAY_NIGHTS`                             | `30`                    | Maximum stay length in calendar nights, from 1 to 365.                       |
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

Preview the configured database before applying the seed.

```sh
npm run seed:destinations -- --dry-run
```

The preview reports current and projected totals, pending country codes and city and category slugs, and seed-key conflicts. It reads existing documents without creating collections or indexes. Review the target database and preview before running `npm run seed:destinations -- --apply`. Calling the seed with no flags also applies it.

The destination seed supplies 11 countries, 30 cities, and 6 categories. With the separate amenity seed, the expected catalog includes 12 amenities. The seed matches countries by code, cities by country ID and slug, and categories by slug or name. It inserts missing records with their translations and leaves every existing record and timestamp intact. Image fields are left empty.

The destination catalog includes the United States (`US`, `USD`), Germany (`DE`, `EUR`), and Russia (`RU`, `RUB`). Country and currency codes follow [ISO 3166-1](https://www.iso.org/iso-3166-country-codes.html) and the [SIX ISO 4217 register](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html).

| City        | Latitude |  Longitude | IANA time zone        | GeoNames record                                                |
| ----------- | -------: | ---------: | --------------------- | -------------------------------------------------------------- |
| New York    | 40.71427 |  -74.00597 | `America/New_York`    | [5128581](https://www.geonames.org/5128581/new-york-city.html) |
| Los Angeles | 34.05223 | -118.24368 | `America/Los_Angeles` | [5368361](https://www.geonames.org/5368361/los-angeles.html)   |
| Miami       | 25.77427 |  -80.19366 | `America/New_York`    | [4164138](https://www.geonames.org/4164138/miami.html)         |
| Berlin      | 52.52437 |   13.41053 | `Europe/Berlin`       | [2950159](https://www.geonames.org/2950159/berlin.html)        |
| Munich      | 48.13743 |   11.57549 | `Europe/Berlin`       | [2867714](https://www.geonames.org/2867714/munich.html)        |
| Hamburg     | 53.55073 |    9.99302 | `Europe/Berlin`       | [2911298](https://www.geonames.org/2911298/hamburg.html)       |

Coordinates come from the [GeoNames gazetteer](https://www.geonames.org/export/) (CC BY 4.0). Time zone identifiers were checked against the [IANA Time Zone Database](https://www.iana.org/time-zones). All destination descriptions are original.

## Hotel and amenity management

`HotelModule` owns hotel records and references the country, city, category, assigned manager, and amenities by MongoDB ObjectId. The city must belong to the selected country. GeoJSON locations use `Point` with `[longitude, latitude]` coordinates and a MongoDB `2dsphere` index. Check-in and check-out are local `HH:MM` values. The API resolves `hotelTimezone` from the city's current IANA time zone.

`AmenityModule` owns ordered, reusable amenity records with unique slugs and case-insensitive names. Administrators can activate or deactivate an amenity, archive it, and restore it. Archiving keeps references intact. Public hotel responses and amenity filters include only active amenities.

Hotels start as `DRAFT`. Publishing from `DRAFT` or `INACTIVE` requires an active country, city and category, valid active amenities, and an active `MANAGER` if one is assigned. A publishable external hotel has a name, 1–5 stars, description, address, location, check-in and check-out times, and one cover image. Fictional branches use the brand and city-level publication rules below. Administrators can deactivate an active hotel or archive a draft, active, or inactive hotel. Restoring an archived hotel returns it to `DRAFT`. Archived records are retained. An active hotel is hidden immediately when its country, city, or category becomes inactive or archived.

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

### Verified hotel catalog seed

Phase 08.4.5-B prepares 50 real hotel candidates, five per country, using the existing destination, category and amenity catalogs. The [catalog research and translation report](docs/hotel-catalog/README.md), [photography attribution](docs/hotel-catalog/photography.md), and [publication-readiness report](docs/hotel-catalog/publication-readiness.md) link to the versioned source manifest.

Run the read-only preview against the intended database.

```sh
npm run seed:hotels -- --dry-run
```

The default mode is a dry run. It reports per-country counts, pending inserts, conflicting identities or relationships, and publication blockers. After approval, run `npm run seed:hotels -- --apply` to insert missing records. Apply mode requires a unique hotel slug index and creates it if needed. Inserts are independent so an interrupted run can be retried. Existing records and timestamps are preserved.

All candidates start as drafts. An unverified classification is left blank on the draft, and publication still requires a valid star classification. Where photography is unavailable or uncleared, the draft keeps its gallery empty. BookNest does not claim a booking partnership with these properties.

### Local catalog media

The backend serves JPEG, PNG, WebP, and AVIF below `/uploads/<area>/<owner>/<filename>`. The public areas are `hotels`, `brands`, `rooms`, `destinations`, and `categories`. Each path uses normalized names, and files are limited to 8 MiB. Reserve `members` for private files. It has no public route. Local publication checks verify the file belongs to the hotel or room type and can be read as the declared image format. Existing catalog HTTPS URLs continue to work.

| Environment variable    | Purpose                                                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MEDIA_STORAGE_ROOT`    | Filesystem directory, resolved from the working directory when relative. Defaults to `./uploads`.                                                                                                                              |
| `MEDIA_PUBLIC_BASE_URL` | The origin the browser can reach. Development defaults to `http://localhost:<PORT>`. Development HTTP origins are limited to `localhost`, `127.0.0.1`, and `[::1]`. Production requires an explicit HTTPS origin with no path. |

MongoDB stores paths such as `/uploads/hotels/the-savoy-a-fairmont-hotel/cover-129726333-44cbc656fd62.webp`. GraphQL resolves those paths against the configured origin. Configure the production reverse proxy to terminate TLS on that origin and forward `/uploads/` to the backend. The route serves only the approved public directory layout. Directory listings, symlinks, and private member media are excluded.

The [photo provenance manifest](src/scripts/hotel-catalog/photography.json) tracks the verified files, original source links, licenses, credits, byte lengths, and checksums. Unpack the verified archive into a local directory, then import it. The importer creates the directory structure as needed and checks each file. Repeating the import skips byte-identical files and stops on a path conflict.

```sh
npm run media:import -- /path/to/unpacked-booknest-media
npm run media:hotels -- --dry-run
```

After explicit Atlas approval, run `npm run media:hotels -- --apply --expect-plan <reviewed-hash>`. The update checks the imported file bytes and exact draft state again before writing. The [Phase 08.4.5-B.2 plan](docs/hotel-catalog/local-media.md) lists the exact proposed paths, sort positions, and cover flags.

#### Filesystem deployment and recovery

The ignored `uploads/` files are **not restored by Git clone or build**. Set `MEDIA_STORAGE_ROOT` to a persistent mounted volume in production. For multiple backend instances, each instance must load the same files at the same relative paths, either from a shared volume or a consistent restored copy. The backend process requires read access, and writes should be limited to the operator performing a verified import. Treat the public directories as addressable by URL, including draft media.

Back up the upload tree separately from MongoDB to a restricted local backup location. Quiesce imports during the backup. Include the private directory only in a backup approved to hold its contents.

```sh
umask 077
tar -czf /path/to/private-backups/booknest-media.tar.gz -C /path/to/persistent/uploads \
  hotels rooms destinations categories members
shasum -a 256 /path/to/private-backups/booknest-media.tar.gz
```

Restore a trusted backup into an empty directory, verify its recorded checksum first, and inspect the restored image checksums before switching the configured root. Avoid overlaying a populated tree.

```sh
mkdir -p /path/to/new-empty-uploads
tar -xzf /path/to/private-backups/booknest-media.tar.gz -C /path/to/new-empty-uploads
```

Set the restored root and restart the backend. Run the media dry run, GET several known image URLs, and verify that a request beneath `/uploads/members/` returns 404. The archive and production filesystem must remain separate from Git.

## Hotel brands and fictional properties

The marketplace and dedicated brand pages use the same hotel records. Existing hotels default to `EXTERNAL_CATALOG`. `BRAND_DEMO` identifies a fictional property. `MANAGED_PROPERTY` is reserved for a future authorized operator workflow. BookNest Hotels & Resorts is a fictional concept with no physical hotels or fulfilled reservations.

GraphQL exposes `getHotelBrands`, `getHotelBrand`, `getBrandHotels`, and `getFlagshipHotel`. Public branches require an active brand, active hotel, and visible destinations and category. Hotel lists and marketplace search accept optional `brandId` and `propertyClassification` filters. Existing sort orders apply. The dedicated brand page defaults to branch display order.

Use `mapLocation` with `locationPrecision` for map pins. The legacy `hotelLocation` field remains available for verified exact coordinates. When an administrator sets exact coordinates, supply the HTTPS verification source. Approximate markers use the catalog city and are excluded from all radius and distance ranking queries.

Preview the brand and destination migration with the following command.

```sh
npm run migrate:hotel-brands -- --dry-run
```

Review the plan hash before any approved application. The [Phase 08.6.5-A architecture and Atlas plan](docs/hotel-catalog/brands.md) includes the planned branches, editorial sections, media provenance, GraphQL operations, and future frontend requirements.

## Room types and physical inventory

A room type belongs to one hotel. Its generated slug is unique within that hotel and survives renaming. It stores capacity, beds, base pricing, images, and amenity references. A physical room belongs to a hotel and a room type at that same hotel. Physical room numbers are normalized for case, Unicode width, and whitespace before the per-hotel uniqueness check. The floor is optional text, such as `B1`. A physical room can move to another room type at the same hotel.

Capacity is independent of the bed count. Each bed type appears at most once with a positive integer quantity. Adult capacity must be at least one. The total capacity must accommodate the maximum adult count and the maximum child count with at least one adult. It cannot exceed the adult and child limits combined. A search for adults and children checks both individual limits and their combined count.

`roomBasePrice` is a positive safe integer in the minor units of `roomCurrency`. In GraphQL, `MinorUnitAmount` accepts numeric integers up to `9007199254740991`. The API returns the integer, the ISO 4217 currency, and its `roomCurrencyMinorUnits` exponent. For example, a value of `1500` means ¥1,500 in JPY, $15.00 in USD, or 1.500 KWD. A new room type defaults to the hotel's current country currency. Changing a stored currency requires an explicit replacement amount. Price sorting requires a currency filter. Currency precision follows the [SIX ISO 4217 register](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html).

Room types begin as `DRAFT`. Only an administrator can publish a draft or inactive type, deactivate an active type, archive it, or restore it to draft. Publication requires completed details, validated capacity and pricing, one valid external HTTPS or local cover image, active referenced amenities, a public parent hotel, and at least one `ACTIVE` physical room of the same inventory mode. Public results hide room types when their hotel, country, city, or category is hidden, or when no matching active physical room remains. Public results also filter out inactive amenities.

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

See [Search and availability](#search-and-availability) for date-based room eligibility and room-night occupancy.

### Demo room catalog

The researched catalog prepares draft room types, illustrative nightly prices in country currency, and three synthetic physical rooms per type. Seeded rooms begin `OUT_OF_SERVICE`. The GraphQL `isDemo` field on room types, managed physical rooms and room availability identifies demo inventory and prices. Search offers expose it through `roomType.isDemo`. Booking responses expose `isDemo: true` because all current BookNest reservations stay within the application and carry no payment or hotel fulfillment.

Use `/uploads/rooms/{hotel-slug}/{room-type-slug}/{filename}` for authorized room photos. Keep reuse evidence and checksums with the manifest and include the files in the filesystem backup.

```sh
npm run seed:room-catalog -- --dry-run
# Execute only after explicit Atlas approval of the current dry-run hash.
npm run seed:room-catalog -- --apply --expect-plan <reviewed-hash>
```

The seed preserves existing room and inventory records and refuses conflicting identifiers. Index creation is separate from the data transaction. If an interruption leaves indexes in place, review the new dry-run hash before retrying. The report includes official sources, demo prices, synthetic identifiers, proposed Atlas changes and the publication blockers. [Room catalog and Atlas plan](docs/hotel-catalog/room-catalog.md)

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

The seeds supply localized text for 11 countries, 30 cities, 6 categories, and 12 amenities. Destinations and categories receive canonical English and their translated fields when inserted. Use the localization migration to backfill eligible missing fields on existing records. It preserves editor-supplied values, explicit clears, and timestamps. A changed canonical field is skipped so the migration cannot attach a translation of stale copy.

```sh
npm run migrate:localization -- --dry-run
```

The default migration mode is read-only. It reports expected and matched records, fields already present, fields skipped because the canonical text changed, and fields it would fill. It creates no collections or indexes. After explicit approval for the target database, `npm run migrate:localization -- --apply` fills eligible missing fields on existing records. The normal `seed:destinations` and `seed:amenities` commands can also insert missing catalog records and therefore write to the configured database. Run tests and preview migrations against isolated MongoDB first.

## Search and availability

`SearchModule` combines language-aware catalog matching with the `AvailabilityModule` room-offer query. It applies public visibility rules and room eligibility before paginating hotels. The same room-offer rules power searches with dates and checks for a specific room type. **Searching and checking availability do not reserve inventory.**

| Operation               | Result                                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `searchHotels`          | A page of qualifying hotels and their room type offers. Supply both stay dates for availability and a stay estimate. Omit both for catalog eligibility and nightly prices. |
| `getAvailableRoomTypes` | A page of qualifying room type offers at one hotel for a dated stay.                                                                                                       |
| `checkRoomAvailability` | A dated yes-or-no check for one room type, with a price estimate when eligible.                                                                                            |
| `getSearchSuggestions`  | Separate lists of visible countries, cities, and hotels with localized names and stable IDs and slugs. Each list defaults to five results and can return up to ten.        |

### Language and filters

Send `Accept-Language` with the selected UI locale. The existing language rules apply, including regional variants, authenticated member preferences when the header is absent, and English fallback for individual fields. Use `Japan`, `Yaponiya`, `일본`, `Япония`, or `日本` with `en`, `uz`, `ko`, `ru`, or `ja` respectively to search for the same destination. Matching is case-insensitive and literal across the selected translation and canonical English. A record that matches both appears once. Slugs remain canonical in every locale.

`searchHotels` accepts destination text, a country or city ID or slug, hotel name, category IDs, a list of hotel star ratings, hotel and room amenity IDs, and a featured flag. It also accepts guest counts, number of rooms, optional stay dates, nightly price bounds, a currency, and a geographic center and radius. The `geo` filter takes `latitude` from −90 to 90, `longitude` from −180 to 180, and `radiusKm` from 0.1 to 1,000. A result's `distanceKm` is populated when a geo filter is provided. Use `DISTANCE_ASC` only with this filter.

List responses have one-based `page`, `pageSize`, `items`, and `total`. The default page size is 20, the maximum page size is 50, and pages are limited to 1,000. Hotel `total` counts hotels with qualifying offers after visibility, search, capacity, and, for dated requests, occupancy checks. A search with dates returns `dateAware: true`. An empty search or availability list returns `items: []` and a zero total when nothing matches. A page beyond the last match returns an empty `items` array with the original total. Each hotel includes up to 20 qualifying offers. Offers are sorted by nightly price when the request specifies a currency and by canonical room type name otherwise. Use `offerCount` for the total qualifying offers and `getAvailableRoomTypes` to page through dated offers for that hotel.

Sort options are `NEWEST` (the default), `NAME_ASC`, `NAME_DESC`, `PRICE_ASC`, `PRICE_DESC`, `STARS_DESC`, and `DISTANCE_ASC`. Name sorting uses canonical hotel names for stable ordering across locales. Price sorting uses each hotel's cheapest qualifying nightly offer in the selected currency. Results use a unique ID as a tie-breaker.

### Dates, room allocation, and prices

Supply `checkIn` and `checkOut` as real calendar dates in `YYYY-MM-DD` format. Check-in must be today or later in the hotel's IANA time zone, and check-out must be later than check-in. A worldwide search evaluates the local date at each candidate hotel and skips hotels where check-in has already passed. A dated request for a specific hotel returns `BAD_USER_INPUT` in that case. The stay limit is `MAX_STAY_NIGHTS`, which defaults to 30 and accepts 1–365 calendar nights. Calendar arithmetic counts nights correctly over daylight-saving changes, leap days, and month or year boundaries.

Occupancy uses the half-open interval `[checkIn, checkOut)`. It includes the check-in night and excludes the check-out night, so stays can meet on a check-out date. An offer needs enough distinct active physical rooms of one room type to accommodate the whole party. Each selected room must be unoccupied on **every** requested night. A room that is in maintenance, out of service, or archived does not qualify. The group must include at least one adult per requested room and fit the room type's adult, child, and total guest limits. Children default to zero and room quantity defaults to one. Requests are bounded to eight rooms, 152 children, and 160 guests in total. Each offer supplies all requested rooms from one room type.

`nightlyPrice`, `minPrice`, and `maxPrice` are per room per night in integer minor units of the specified ISO 4217 currency. Supply a matching `currency` for price filtering or sorting, for example `"JPY"` or `"USD"`. Read `currencyMinorUnits` to format a price correctly. Offers carry their own currencies. The backend performs no currency conversion and does not compare prices across currencies.

`estimatedTotalPrice` multiplies nightly price by rooms and calendar nights, with a safe-integer check. For example, 15,000 USD minor units per night for two rooms for three nights is 90,000 USD minor units. Dated searches and availability lists filter out offers whose stay estimates would overflow the safe-integer range. An otherwise eligible single-room-type check returns `BAD_USER_INPUT` for overflow. The estimate excludes taxes, fees, and pricing adjustments and is subject to booking confirmation. Undated searches have no night count or stay estimate.

### GraphQL examples

Use `POST http://localhost:7005/graphql` with `Content-Type: application/json` and, for example, `Accept-Language: ja-JP`.

```graphql
query Search($input: SearchHotelsInput!) {
  searchHotels(input: $input) {
    dateAware
    total
    page
    pageSize
    items {
      hotel {
        _id
        hotelName
        hotelSlug
      }
      country {
        countryName
      }
      city {
        cityName
      }
      category {
        categoryName
      }
      amenities {
        amenityName
      }
      distanceKm
      offerCount
      offers {
        roomType {
          roomTypeSlug
          roomTypeName
        }
        roomAmenities {
          amenityName
          amenitySlug
        }
        nightlyPrice
        currency
        currencyMinorUnits
        rooms
        nights
        estimatedTotalPrice
      }
    }
  }
}

query AvailableTypes($input: AvailableRoomTypesInput!) {
  getAvailableRoomTypes(input: $input) {
    total
    page
    pageSize
    items {
      roomType {
        roomTypeSlug
        roomTypeName
        roomMaxGuests
      }
      nightlyPrice
      currency
      currencyMinorUnits
      rooms
      nights
      estimatedTotalPrice
    }
  }
}

query CheckRoom($input: CheckRoomAvailabilityInput!) {
  checkRoomAvailability(input: $input) {
    available
    checkIn
    checkOut
    nights
    rooms
    currency
    nightlyPrice
    estimatedTotalPrice
  }
}

query Suggestions($input: SearchSuggestionsInput!) {
  getSearchSuggestions(input: $input) {
    countries {
      _id
      name
      slug
    }
    cities {
      _id
      name
      slug
      countrySlug
    }
    hotels {
      _id
      name
      slug
      countrySlug
    }
  }
}
```

For an undated search, use `{"input":{"destination":"日本","adults":2,"page":1,"pageSize":10,"sort":"NAME_ASC"}}`. For a dated room check, use `{"input":{"hotelSlug":"your-hotel","roomTypeSlug":"your-room-type","checkIn":"2027-06-13","checkOut":"2027-06-16","adults":2,"children":1,"rooms":1}}`, replacing the slugs and dates with your selections. For `AvailableTypes`, send the hotel slug, dates, party size, and optional pagination. For suggestions, use `{"input":{"search":"日本","limit":5}}`.

This search response shows the page metadata when no hotels qualify.

```json
{
  "data": {
    "searchHotels": {
      "total": 0,
      "dateAware": false,
      "page": 1,
      "pageSize": 10,
      "items": []
    }
  }
}
```

### Integration and performance

Availability reads `roomnightoccupancies`, which has a unique compound index on `roomId` and local `stayDate`. Public results expose the offer and price, with physical room IDs, room numbers, inventory counts, occupancy, and reservation data kept private. Geospatial filtering uses the existing hotel `2dsphere` location index. Eligibility and room-night filtering happen in MongoDB before pagination. Search loads localized details only for the selected page. The application resolves the active city time zones near date rollover to apply the same calendar rules in worldwide search and individual hotel checks.

For Phase 07, recheck dates, guest capacity, price, room status, and whole-stay occupancy when confirming a booking. Use the same room-night collection and claim each room and night atomically with the booking so a concurrent request cannot allocate those nights twice. Availability is a snapshot and can change before confirmation. This phase does not write reservations or holds.

Handle invalid filters and dates using GraphQL `extensions.code` values such as `BAD_USER_INPUT`. A missing or hidden hotel or room type can return `NOT_FOUND`. Treat `available: false` as a valid check result. For an unavailable visible room type, the check can return its currency with null prices. Frontend caches should account for the effective language and authenticated member preference. Availability should be fetched again for a current estimate or after the party, dates, currency, or filters change.

## Demo booking and reservations

BookNest can hold and confirm unpaid demo bookings. A confirmation records a BookNest reservation and protects its room nights in the demo system. It does not represent payment or a commercial hotel reservation. `paymentStatus` is separate from `bookingStatus` and is always `UNPAID` in this phase.

### Lifecycle and inventory

| Starting status | Allowed next status | Rule                                                                                                                                |
| --------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `HELD`          | `CONFIRMED`         | The owning customer confirms while the hold is valid and the local check-in has not passed. The same room nights remain claimed.    |
| `HELD`          | `CANCELLED`         | The customer or an administrator cancels before expiry.                                                                             |
| `HELD`          | `EXPIRED`           | The hold deadline passes. Public availability ignores the claim immediately. Cleanup retains the booking and removes its occupancy. |
| `CONFIRMED`     | `CANCELLED`         | The customer or administrator cancels before the local check-in calendar date under the demo policy.                                |
| `CONFIRMED`     | `COMPLETED`         | An administrator or the currently assigned manager completes the booking on or after the local checkout date.                       |

Cancellation, expiration, and completion retain the booking, snapshots, and lifecycle timestamps and release its occupancy. Terminal statuses cannot transition again. Retrying a successful confirmation, cancellation, or completion while the booking is still in that action's result state returns the existing record. The first cancellation reason is preserved. There are no refunds in the demo flow.

`BOOKING_HOLD_MINUTES` defaults to 15 and accepts integers from 1 to 60. Use the returned `holdExpiresAt` to display a countdown, and handle a server rejection when the hold expires. Each member may have up to three active holds and ten successful new holds in a rolling minute. MongoDB serializes these checks per member across processes. A separate GraphQL rate limit allows 40 hold requests per minute per IP and per process.

`BookingModule` uses the same local date and guest-capacity rules as search. It revalidates catalog publication, room type status, and physical room eligibility and allocates distinct rooms across the whole half-open stay `[checkIn, checkOut)`. Each claim lives in `roomnightoccupancies`. A replica-set transaction writes the booking and all claims together. The unique `(roomId, stayDate)` index prevents each physical room night from being claimed twice. Transactions share the hotel revision guard with room and room-type writes and manager reassignment. Creation also checks and writes the destination versions so concurrent catalog changes cannot pass stale visibility checks. Future active reservations protect physical room status or type, room-type capacity or publication, hotel relocation or depublication, and city timezone. The protection check can remain active briefly after checkout near worldwide date rollover. Catalog visibility changes alone leave existing bookings and their snapshots accessible to authorized callers.

The transaction code retries transient failures and uncertain commits separately with bounded attempts. If a request returns `BOOKING_RETRY` or times out, retry with the original inputs. Holds are visible to availability immediately after commit. Confirmation removes the claim deadline, cancellation removes the claims, and new reservations reclaim expired holds transactionally. No TTL collection deletion is used for correctness.

### Price, identity, and checkout

Use GraphQL at `http://localhost:7005/graphql` with a bearer token. Send the UI locale in `Accept-Language`; the existing member language and English field fallback also apply. Booking display names come from the canonical hotel and room type names and their translations at the time of the hold. The guest's names, email, international phone (for example `+819012345678`), and optional special requests are private to authorized booking operations. Render guest text as plain text. The API does not return physical room IDs or numbers.

1. Search and check availability. Pass the selected hotel and room type IDs, the same dates and guests, and the displayed nightly price and currency into checkout.
2. Generate a new stable 16–128 character `idempotencyKey` for each intended hold. Keep the key across transport retries. The key and normalized request fingerprint are scoped to the authenticated member and hold creation. A matching retry returns the original booking identity and current lifecycle state. A changed payload with the same successful key returns `BOOKING_IDEMPOTENCY_CONFLICT`.
3. Provide `expectedNightlyPrice` and `expectedCurrency` together to check a prior quote. On `BOOKING_PRICE_CHANGED`, refresh the offer and have the customer explicitly accept the new price before submitting it. When neither field is provided, the hold uses the current server price. The server never accepts a total from the client. `priceSnapshot` stores the per-room nightly minor units, currency and precision, nights, rooms, total accommodation minor units, and when it was captured. Confirmation retains this snapshot.
4. Show the booking reference and the server's deadline from the hold. Confirm only as an unpaid demo reservation. If checkout ends, cancel using the same booking ID or reference to release inventory.

```graphql
mutation Hold($input: CreateBookingHoldInput!) {
  createBookingHold(input: $input) {
    _id
    bookingReference
    bookingStatus
    paymentStatus
    holdExpiresAt
    priceSnapshot {
      currency
      currencyMinorUnits
      nightlyPrice
      numberOfNights
      numberOfRooms
      totalPrice
    }
  }
}
```

```json
{
  "input": {
    "hotelId": "<hotel ID from search>",
    "roomTypeId": "<room type ID from search>",
    "checkIn": "2030-05-01",
    "checkOut": "2030-05-04",
    "adults": 2,
    "children": 0,
    "rooms": 1,
    "expectedNightlyPrice": 15000,
    "expectedCurrency": "JPY",
    "idempotencyKey": "<unique key for this attempt>",
    "guestInformation": {
      "firstName": "Akiko",
      "lastName": "Example",
      "email": "guest@example.test",
      "phone": "+819012345678"
    }
  }
}
```

```graphql
mutation Confirm($booking: BookingLookupInput!) {
  confirmBooking(input: $booking) {
    bookingReference
    bookingStatus
    paymentStatus
    confirmedAt
  }
}

mutation Cancel($input: CancelBookingInput!) {
  cancelBooking(input: $input) {
    bookingReference
    bookingStatus
    cancelledAt
  }
}

query History($filters: BookingListInput!, $booking: BookingLookupInput!) {
  getMyBookings(input: $filters) {
    total
    page
    pageSize
    items {
      bookingReference
      bookingStatus
    }
  }
  getMyBooking(input: $booking) {
    bookingReference
    bookingStatus
    hotelName
    roomTypeName
  }
}

query Operations($filters: ManagedBookingListInput!) {
  getMyHotelBookings(input: $filters) {
    total
    items {
      bookingReference
      bookingStatus
    }
  }
}
```

Pass exactly one of `id` or `bookingReference` for a lookup. Customers can only access their own bookings. Administrators can use `getAllBookingsByAdmin`, `getBookingByAdmin`, `cancelBookingByAdmin`, and `completeBookingByAdmin`. Managers can use `getMyHotelBookings`, `getMyHotelBooking`, and `completeMyHotelBooking` for currently assigned hotels. Managers cannot cancel or edit payment or pricing. Managed lists support exact dates for `checkIn` and `checkOut`, a UTC calendar day for `createdDate`, and room currency, member, hotel, reference and status filters. List sort options are `NEWEST`, `OLDEST`, `CHECK_IN_ASC`, and `CHECK_IN_DESC`, with stable ID tie-breaks. `UPCOMING` includes stays whose local checkout date has not arrived, including in-progress stays. `PAST` includes stays on or after checkout. Combine period and status filters as needed.

Use GraphQL `extensions.code` for frontend error handling. Booking codes include `BOOKING_HOLD_EXPIRED`, `BOOKING_HOLD_LIMIT`, `BOOKING_RATE_LIMIT`, `BOOKING_UNAVAILABLE`, `BOOKING_CAPACITY`, `BOOKING_INVALID_TRANSITION`, `BOOKING_PRICE_CHANGED`, `BOOKING_PRICE_UNAVAILABLE`, `BOOKING_IDEMPOTENCY_CONFLICT`, and `BOOKING_RETRY`.

### Expiration cleanup and deployment

After building, schedule the bounded cleanup command for the booking database. A batch defaults to 100 holds and accepts a maximum of 500. Run repeated batches if there is a backlog. Multiple processes can run safely because each cleanup transaction changes only a still-held expired booking and deletes only that booking's claims. Read paths treat expired holds as expired even before cleanup. Use a MongoDB replica set or Atlas for booking transactions.

```sh
npm run build
npm run bookings:expire -- 100
```

There is no data backfill. Existing room-night rows without a booking or expiry retain their blocking behavior. The application initializes the booking collection and indexes through its existing model initialization path, including the room-night index on `bookingId`. If deployment uses restricted database credentials, arrange index creation before routing booking traffic. Roll out the updated search and availability code with booking writes so every reader understands deadlines.

Future payment integration should use provider-side idempotency, verify payment events server-side, and reconcile a payment outcome with the hold lifecycle before deciding whether confirmation can proceed. Keep the captured price and currency as the payment basis and preserve a distinct payment state.

## Verification

```sh
npm run lint
npx --no-install tsc --noEmit
npm test
npm run test:e2e
npm run build
npm audit
npm audit --omit=dev
```

The auth, catalog, hotel, room, localization, search and availability, and booking e2e suites each use a separate temporary MongoDB instance with generated JWT secrets, then stop the instance. The room, localization, search and availability, and booking suites start replica sets. The first run may download MongoDB 8.0.18. The suites require local loopback access and run against their own temporary databases.
