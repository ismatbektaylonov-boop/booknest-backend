# Hotel brands and fictional properties

BookNest Hotels & Resorts is a fictional hospitality portfolio. Its five concepts have no operating hotel, street address, ownership or partnership claim, real availability, or fulfilled reservation. The global marketplace continues to use the existing hotel, room, stock, availability, and booking services. A real-world listing in the marketplace does not imply a relationship with BookNest.

## Data model and authorization

`hotelbrands` stores brands with a stable MongoDB ID and unique slug, a publication status, creation and update timestamps, localized content, an optional media gallery, and a five-color design palette. Brand names, tagline, short description, full description, story, philosophy, and disclosure can be localized in `en`, `uz`, `ko`, `ru`, and `ja`. Each field falls back to its canonical value. BookNest's initial copy preserves its official display name across locales. The reviewed record is fictional, has no media, and begins `DRAFT`. [Initial identity and branch manifest](../../src/scripts/brand-catalog/booknest-brand.ts)

| Palette role | Initial color |
| ------------ | ------------- |
| Background   | `#FAF9F6`     |
| Secondary    | `#EDE8DF`     |
| Primary      | `#183B35`     |
| Accent       | `#C3A36B`     |
| Text         | `#202724`     |

Hotels keep their existing entity and may carry a brand ID and branch profile. A branch has a brand-scoped slug, a flagship flag, an editorial display order, a localized architectural concept, a localized interior concept, and a localized disclosure. The partial unique indexes enforce unique slugs within a brand and a single flagship per brand, including drafts. The branch display order applies only on the dedicated brand page. General search retains its existing sort orders.

| Property classification | Meaning and behavior                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXTERNAL_CATALOG`      | Legacy records and unaffiliated catalog properties. Records with an absent classification read as external.                                                                        |
| `BRAND_DEMO`            | Fictional branch. Use city-level location and demo room types and rooms. Hotel and brand publication and active destination checks govern public discovery, offers, and new holds. |
| `MANAGED_PROPERTY`      | Reserved. The current publication and booking paths reject this classification.                                                                                                    |

Administrators manage brands and may assign an unbranded hotel draft without existing inventory, gallery photos, or operational contact data to a fictional brand. Existing researched marketplace hotels cannot be converted to concepts. Assignment locks the shared hotel revision inside an inventory transaction, and the assigned brand and branch slug remain stable. Administrators may edit branch design text, order, and flagship designation on a draft. Managers can update editorial sections and their existing permitted fields on assigned properties. Brand affiliation, property classification, flagship, assignment, and publication remain protected. Archiving preserves records. Restoring a brand returns it to draft.

Fictional properties can use the existing demo hold, cancellation, and occupancy transactions after an independently approved publication. New room types inherit the demo flag from a fictional parent. Search, direct availability, public room listings, and booking holds enforce it. A brand cannot change settlement, inventory locking, authorization scope, or fulfillment. The API's existing booking `isDemo` remains true for simulated reservations.

## Five planned branches

The concepts share rhythmic facades, sheltered courtyards, and warm material transitions. Individual interiors draw on local design traditions. The records below are plans only. The seed creates no hotels, rooms, or booking records.

| Branch            | Stable slug         | Country / city          | Currency | Interior                   | Order | Flagship |
| ----------------- | ------------------- | ----------------------- | -------- | -------------------------- | ----: | -------- |
| BookNest Seoul    | `booknest-seoul`    | South Korea / Seoul     | KRW      | Korean Contemporary Luxury |     1 | Yes      |
| BookNest London   | `booknest-london`   | United Kingdom / London | GBP      | British Timeless Elegance  |     2 |          |
| BookNest Tashkent | `booknest-tashkent` | Uzbekistan / Tashkent   | UZS      | Modern Silk Road Heritage  |     3 |          |
| BookNest Tokyo    | `booknest-tokyo`    | Japan / Tokyo           | JPY      | Japanese Zen Luxury        |     4 |          |
| BookNest Moscow   | `booknest-moscow`   | Russia / Moscow         | RUB      | Modern Imperial Elegance   |     5 |          |

## Map policy

- `EXACT` means a verified real property point in GeoJSON `[longitude, latitude]` order. New exact points require coordinates and an administrator-supplied HTTPS evidence URL. Updating a point or moving a hotel to a different destination invalidates prior evidence unless the edit provides evidence for the new point. The existing catalog manifest supplies the original verified coordinates for legacy seeded hotels. Their original exact search behavior remains available.
- `CITY_LEVEL` uses the current destination city's catalog coordinates in `mapLocation`. BookNest branches use this precision, have no street address, and expose no entrance point. Display the marker as an approximate concept location. Radius queries and distance sorting omit city-level hotels.
- `UNSPECIFIED` exposes no public map pin or distance. An administrator can inspect legacy unverified coordinates while researching a source.

## Editorial sections and media

`experienceSections` is an optional list of unique section kinds. Each section has a canonical title and description, optional field-level translations, and ordered media references. Updates replace the list as a single editorial document. The types are Overview, Accommodation, Dining, Wellness & Spa, Experiences, Meetings & Events, Gallery, Destination Guide, and Hotel Information. These are content sections. Dining, spa, event, loyalty, and concierge workflows have separate future scope.

| Content                                  | Local media path                                           |
| ---------------------------------------- | ---------------------------------------------------------- |
| Brand identity or shared portfolio asset | `uploads/brands/{brand-slug}/{category}-{asset}.webp`      |
| Property and editorial image             | `uploads/hotels/{hotel-slug}/{category}-{asset}.webp`      |
| Room-specific image                      | `uploads/rooms/{hotel-slug}/{room-type-slug}/{asset}.webp` |

Categorize property images as exterior day or night, lobby and reception, guest rooms, suites, restaurant, lounge, spa, swimming pool, fitness, meetings and events, or architectural and cultural detail. The media input includes alt text, credit, provenance, source URL, license URL, and SHA-256 for local files. `AI_GENERATED_CONCEPT` is for original local fictional renders. Frontend clients must mark them as concept visuals. `LICENSED_PHOTOGRAPH` requires a source and explicit license evidence. Keep asset-level permission and credit records with the associated files. Every main gallery image on a fictional property must match a verified local concept reference before the property can be published. Existing external hotel galleries are preserved. Asset binaries are ignored by Git. Refer to the existing persistent filesystem and backup procedure. [Local media deployment](local-media.md)

## GraphQL and future frontend integration

| Access           | Operations                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Public           | `getHotelBrands(input)`, `getHotelBrand(slug)`, `getBrandHotels(brandSlug, input)`, `getFlagshipHotel(brandSlug)`                           |
| Administrator    | `getAllHotelBrandsByAdmin`, `getHotelBrandByAdmin`, `createHotelBrand`, `updateHotelBrand`, `changeHotelBrandStatus`, `setHotelBrandBranch` |
| Assigned manager | Existing `getMyHotels` and `updateMyHotel`, including localized `experienceSections` for their assigned brand hotels                        |

Use the existing pagination format and `Accept-Language`. A visible brand may have zero public branches or no visible flagship. In that case the flagship query returns null. An unpublished brand returns `NOT_FOUND` from public detail and branch operations. Render the portfolio page under a dedicated brand route, choose the palette from `design`, and label concept listings, renders, and simulated booking interactions in each locale. Use `propertyClassification`, `locationPrecision`, and the existing room, availability and booking demo flags to drive those labels. Avoid showing any address or directions claim for a concept. General marketplace routes can use explicit brand or property filters when the user chooses them.

For a future legitimate operator, reuse the brand identity, content, queries and media storage and add an explicit authorization process for managed properties. Any real inventory, contract, payment or fulfillment integration needs independent controls and a separate rollout. This model does not create tenant accounts or change how managers receive authority over individual properties.

## Read-only Atlas plan

Two consecutive dry runs against `BookNest` agreed. Atlas had 10 countries, 29 cities, 50 draft external hotels, 35 existing hotel images, 21 room types, 63 physical rooms, and zero booking or occupancy records. There were zero conflicts. No records or indexes were written.

**Plan SHA-256**

`c64c5af89298a9bc6c4bcf5f21a951417f131c4ff8d6e8c03f5a05fb2af25b2b`

| Collection    | Exact planned insert                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hotelbrands` | One `booknest-hotels-and-resorts` record in `DRAFT` with the approved palette, five-language identity and concept disclosure, empty media, and revision 0.                                       |
| `countries`   | One active `RU/russia` record with `RUB`, `countryFeatured: false`, and five-language names and descriptions.                                                                                    |
| `cities`      | One active `RU/moscow` record bound to the inserted country ID, with `cityFeatured: true`, `Europe/Moscow`, latitude `55.75204`, longitude `37.61781`, and five-language names and descriptions. |

New records get MongoDB IDs and creation and update timestamps when applied. The original English destination copy and four translations are shared with the existing destination seed. [Destination records](../../src/scripts/destination-data.ts) · [Localized text](../../src/scripts/localized-seed-data.ts) · [Brand record](../../src/scripts/brand-catalog/booknest-brand.ts)

Russia's alpha-2 country code is `RU`, its ISO currency is `RUB`, and Moscow uses `Europe/Moscow`. The Moscow coordinates are the city-level gazetteer marker from GeoNames record 524901. [UK geographical names factfile](https://assets.publishing.service.gov.uk/media/68419a05578282a4b102c093/Russia_Toponymic_Factfile.pdf) · [SIX ISO 4217 currency register](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html) · [IANA time zone database](https://data.iana.org/time-zones/tzdb/europe) · [GeoNames Moscow](https://www.geonames.org/524901/moscow.html)

| Namespace           | Planned index name                                    | Ordered keys                                                 | Constraints                                                       |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------- |
| `hotelbrands` (new) | `_id_`                                                | `_id +1`                                                     | MongoDB default                                                   |
| `hotelbrands`       | `slug_1`                                              | `slug +1`                                                    | Unique                                                            |
| `hotelbrands`       | `status_1_name_1__id_1`                               | `status +1, name +1, _id +1`                                 | Default                                                           |
| `hotels`            | `brandId_1_branch.slug_1`                             | `brandId +1, branch.slug +1`                                 | Unique, partial for an ObjectId brand and string branch slug      |
| `hotels`            | `brandId_1_branch.flagship_1`                         | `brandId +1, branch.flagship +1`                             | Unique, partial for an ObjectId brand and `branch.flagship: true` |
| `hotels`            | `brandId_1_hotelStatus_1_branch.displayOrder_1__id_1` | `brandId +1, hotelStatus +1, branch.displayOrder +1, _id +1` | Default                                                           |

The necessary destination uniqueness indexes already exist. The plan has zero updates to existing records and results in 11 countries and 30 cities. It preserves all existing catalog content and timestamps, hotels and media, inventory, user and session data, and booking and occupancy records. No Russian external hotels or fictional branches are inserted.

```sh
npm run migrate:hotel-brands -- --dry-run
# After separate Atlas approval and a matching dry run:
npm run migrate:hotel-brands -- --apply --expect-plan <reviewed-hash>
```

The command defaults to dry run. It refuses mismatched hashes, slug and identity conflicts, and incompatible or conflicting indexes. Indexes are created before the single documented insert transaction. If an interruption leaves approved indexes in place, rerun the dry run for separate review of the remaining work. A successful apply reruns with zero changes. Use this reviewed workflow before deploying a build that can initialize the new Mongoose indexes on Atlas.
