# Researched room catalog and demo inventory

The catalog covers 21 room types at the 10 properties that passed hotel publication checks. The Atlas preflight verified 10 countries, 29 cities, 50 hotel drafts, and 35 existing hotel images. All 50 hotels remain drafts. Each room row has an official source and a verification date in the [research manifest](../../src/scripts/room-catalog/rooms.json).

| Country        | Properties | Room types | Proposed synthetic rooms | Currency | Minor-unit exponent |
| -------------- | ---------: | ---------: | -----------------------: | -------- | ------------------: |
| Japan          |          4 |          9 |                       27 | JPY      |                   0 |
| United Kingdom |          2 |          4 |                       12 | GBP      |                   2 |
| United States  |          2 |          4 |                       12 | USD      |                   2 |
| Germany        |          2 |          4 |                       12 | EUR      |                   2 |

## Room research and demo prices

Prices are illustrative nightly amounts in integer minor units. They do not describe hotel rates, discounts, or actual availability. The booking application has no agreement to send reservations to these hotels and initiates no payment.

The operator total applies only to the selected room configuration where verified. A dash marks an unconfirmed total. Demo capacity is listed as adults / children / total. Where the operator gave only a single total or the split was unclear, the seed allows one adult and zero children as a conservative demo setting. Hotel age policies and extra-bed conditions appear in the notes where documented. The demo API uses aggregate guest counts.

Mapped room amenities only include facts supported by the room source that match an existing amenity. Where the table lists a dash, no amenity reference is seeded. Selected room features without a matching amenity are described in the text. The manifest also records occupancy qualifications and original descriptions. Room category names use the official English display name, with a configuration qualifier where needed.

### Japan

| Hotel                  | Room type and source                                                                                                                                                                                                      | Size (m²) | Beds       | Operator total | Demo capacity | Demo nightly minor units | Room amenity slugs               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------: | ---------- | -------------: | ------------- | -----------------------: | -------------------------------- |
| Fairmont Tokyo         | [Fairmont King](https://www.fairmont.com/en/hotels/tokyo/fairmont-tokyo/rooms/kgd.room.html) [Source 2](https://www.fairmont.com/en/hotels/tokyo/fairmont-tokyo/rooms.html)                                               |        52 | 1 × king   |              4 | 2 / 2 / 4     |               JPY 48,000 | —                                |
| Fairmont Tokyo         | [Fairmont Twin](https://www.fairmont.com/en/hotels/tokyo/fairmont-tokyo/rooms/twd.room.html) [Source 2](https://www.fairmont.com/en/hotels/tokyo/fairmont-tokyo/rooms.html)                                               |        52 | 2 × single |              4 | 2 / 2 / 4     |               JPY 48,000 | —                                |
| Pullman Tokyo Tamachi  | [Superior Room, King Bed](https://pullman.accor.com/en/hotels/tokyo/B137/rooms.html) [Source 2](https://www.pullmantokyotamachi.com/hotel/faqs/)                                                                          |        29 | 1 × king   |              3 | 2 / 1 / 3     |               JPY 25,500 | —                                |
| Pullman Tokyo Tamachi  | [Superior Room, Two Single Beds](https://pullman.accor.com/en/hotels/tokyo/B137/rooms.html) [Source 2](https://www.pullmantokyotamachi.com/hotel/faqs/)                                                                   |        29 | 2 × single |              3 | 2 / 1 / 3     |               JPY 25,500 | —                                |
| Pullman Tokyo Tamachi  | [Deluxe Room, King Bed](https://pullman.accor.com/en/hotels/tokyo/B137/rooms.html) [Source 2](https://www.pullmantokyotamachi.com/hotel/faqs/)                                                                            |        29 | 1 × king   |              3 | 2 / 1 / 3     |               JPY 28,800 | —                                |
| Swissôtel Nankai Osaka | [Swiss Select King](https://all.accor.com/hotel/A5C3/index.en.shtml)                                                                                                                                                      |        26 | 1 × king   |              2 | 1 / 0 / 1     |               JPY 27,800 | `air-conditioning`, `free-wi-fi` |
| Swissôtel Nankai Osaka | [Swiss Select Twin](https://all.accor.com/hotel/A5C3/index.en.shtml) [Source 2](https://swissotel.accor.com/en/hotels/osaka/A5C3/rooms/TWA.html) [Source 3](https://swissotelnankaiosaka.com/swissotel-nankai-osaka/faq/) |        32 | 2 × single |              3 | 3 / 0 / 3     |               JPY 30,200 | `air-conditioning`, `free-wi-fi` |
| Mercure Kyoto Station  | [Superior King](https://www.mercure-kyoto-station.com/guest-rooms/superior-king/)                                                                                                                                         |        23 | 1 × king   |              2 | 1 / 0 / 1     |               JPY 17,800 | —                                |
| Mercure Kyoto Station  | [Superior Twin](https://www.mercure-kyoto-station.com/guest-rooms/superior-twin/)                                                                                                                                         |        23 | 2 × single |              2 | 1 / 0 / 1     |               JPY 17,800 | —                                |

### United Kingdom

| Hotel                   | Room type and source                                                                                                                                                     | Size (m²) | Beds      | Operator total | Demo capacity | Demo nightly minor units | Room amenity slugs |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------: | --------- | -------------: | ------------- | -----------------------: | ------------------ |
| The Savoy               | [Superior Queen Room](https://www.thesavoylondon.com/rooms-and-suites/superior-queen-room)                                                                               |        27 | 1 × queen |              — | 1 / 0 / 1     |               GBP 39,000 | —                  |
| The Savoy               | [Deluxe King Room](https://www.thesavoylondon.com/rooms-and-suites/deluxe-king-room) [Source 2](https://www.fairmont.com/en/hotels/london/the-savoy/rooms/kga.room.html) |        31 | 1 × king  |              2 | 1 / 0 / 1     |               GBP 45,000 | —                  |
| Sofitel London St James | [Classic Room, Queen Bed](https://all.accor.com/hotel/3144/index.en.shtml)                                                                                               |        23 | 1 × queen |              2 | 1 / 0 / 1     |               GBP 28,500 | —                  |
| Sofitel London St James | [Superior Room, King Bed](https://all.accor.com/hotel/3144/index.en.shtml)                                                                                               |        26 | 1 × king  |              2 | 1 / 0 / 1     |               GBP 32,000 | —                  |

### United States

| Hotel                  | Room type and source                                                                                                      | Size (m²) | Beds     | Operator total | Demo capacity | Demo nightly minor units | Room amenity slugs |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------: | -------- | -------------: | ------------- | -----------------------: | ------------------ |
| The Plaza              | [Plaza King](https://www.fairmont.com/en/hotels/new-york-city/the-plaza/rooms/kgc.room.html)                              |        44 | 1 × king |              2 | 1 / 0 / 1     |               USD 54,000 | —                  |
| The Plaza              | [Grand Luxe King](https://www.fairmont.com/en/hotels/new-york-city/the-plaza/rooms/sob.room.html)                         |        58 | 1 × king |              4 | 1 / 0 / 1     |               USD 63,000 | —                  |
| Fairmont Century Plaza | [Fairmont Guestroom](https://www.fairmontcenturyplaza.com/accommodations/fairmont-guestroom/)                             |     29.73 | 1 × king |              2 | 1 / 0 / 1     |               USD 26,000 | —                  |
| Fairmont Century Plaza | [Deluxe Sunset View Guestroom, King](https://www.fairmontcenturyplaza.com/accommodations/deluxe-sunset-view-guest-rooms/) |     43.01 | 1 × king |              — | 1 / 0 / 1     |               USD 31,500 | —                  |

### Germany

| Hotel                            | Room type and source                                                                                                                                                                                                               | Size (m²) | Beds      | Operator total | Demo capacity | Demo nightly minor units | Room amenity slugs |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------: | --------- | -------------: | ------------- | -----------------------: | ------------------ |
| Sofitel Munich Bayerpost         | [Superior Room, King configuration](https://www.sofitel-munich.com/rooms-suites/superior-room/)                                                                                                                                    |        27 | 1 × king  |              — | 1 / 0 / 1     |               EUR 21,000 | `free-wi-fi`       |
| Sofitel Munich Bayerpost         | [Luxury Room, King configuration](https://www.sofitel-munich.com/rooms-suites/luxury-room/)                                                                                                                                        |        27 | 1 × king  |              — | 1 / 0 / 1     |               EUR 24,500 | `free-wi-fi`       |
| Fairmont Hotel Vier Jahreszeiten | [Fairmont Garden View Queen](https://www.fairmont.com/en/hotels/hamburg/fairmont-hotel-vier-jahreszeiten/rooms/dbaci.room.html) [Source 2](https://www.fairmont.com/en/hotels/hamburg/fairmont-hotel-vier-jahreszeiten/rooms.html) |        25 | 1 × queen |              1 | 1 / 0 / 1     |               EUR 24,000 | —                  |
| Fairmont Hotel Vier Jahreszeiten | [Deluxe Garden View King](https://www.fairmont.com/en/hotels/hamburg/fairmont-hotel-vier-jahreszeiten/rooms/kgaz.room.html)                                                                                                        |        32 | 1 × king  |              2 | 1 / 0 / 1     |               EUR 30,000 | —                  |

## Translation and photography

All 21 rooms have an original English description and descriptions in Uzbek, Korean, Russian, and Japanese. The database stores English in the canonical field. Missing translated fields fall back independently to English. Room names, category identity, slugs, prices and bed configurations are shared across locales.

No candidate had both a photograph confirmed to depict its exact room category and documented reuse permission. Official galleries supply room identification but no verified grant for BookNest reuse. The Commons examples for Fairmont Tokyo and Pullman Tokyo Tamachi depict the buildings. The Sofitel London St James photo feed did not establish a reusable match for either selected room category. The hotel and brand research is recorded in the manifest. [Accor terms](https://all.accor.com/a/en/information/legal-conditions.html) · [Fairmont Tokyo Commons example](https://commons.wikimedia.org/wiki/File:Fairmont_Tokyo_05.jpg) · [Pullman Tokyo Tamachi Commons category](https://commons.wikimedia.org/wiki/Category:Pullman_Tokyo_Tamachi) · [Sofitel London St James photo feed](https://www.flickr.com/photos/sofitel-london-saint-james/with/8426081533/)

The seed includes zero room images and the phase adds zero binaries. Future verified assets can use `uploads/rooms/{hotel-slug}/{room-type-slug}/`. Store the room association, original file and source URLs, the rights holder, license URL, required attribution, verification date, dimensions, media type, byte count, and SHA-256 in the manifest. Room covers must be landscape and unique within the room gallery. The dry run checks local file availability, format and digest and will stop on a missing or changed asset. License evidence and category identification remain editorial checks.

## Publication readiness

Zero hotel and room-type pairs in this phase are ready for publication. The 10 parent hotels pass the backend hotel checks and remain `DRAFT`. All 21 room types lack an authorized cover and each synthetic room begins `OUT_OF_SERVICE`. Those conditions leave the drafts out of public search and checkout. Even once assets are cleared, publication would need a separate review and approval. Demo tagging and publication requirements still apply.

## Exact Atlas dry-run plan

Database `BookNest`. Two consecutive read-only runs returned the same plan and hash. There were zero identifier or index conflicts and zero writes. The `roomtypes` and `rooms` namespaces are absent. `bookings` and `roomnightoccupancies` both contained zero rows and are outside the write scope.

**Plan SHA-256**

`a5e15980dead8a43ac9b818fb029488136e1b84305047f5009b79b28e13742b3`

The reviewed plan would create the two room collections along with MongoDB’s default `_id_` index for each and the eight schema-defined indexes listed below. It would insert 21 `DRAFT` room types and 63 `OUT_OF_SERVICE` physical rooms with `isDemo: true` and the listed synthetic room numbers. Stable seed keys are `{hotel-slug}/{room-type-slug}` and `{hotel-slug}/{room-type-slug}/{slot}`. The transaction increments only the internal revision of each of the 10 parent drafts to serialize with existing hotel and inventory writes. Hotel status, IDs, relationships, timestamps, administrator content and existing images are preserved. The seed creates no bookings, occupancy or payments.

| Collection  | Ordered index keys                                                     | Options                                               |
| ----------- | ---------------------------------------------------------------------- | ----------------------------------------------------- |
| `roomtypes` | `hotelId +1, roomTypeSlug +1`                                          | `unique: true`                                        |
| `roomtypes` | `hotelId +1, roomStatus +1, roomTypeName +1, _id +1`                   | Default                                               |
| `roomtypes` | `hotelId +1, roomStatus +1, roomCurrency +1, roomBasePrice +1, _id +1` | Default                                               |
| `roomtypes` | `roomAmenities +1, roomStatus +1`                                      | Default                                               |
| `rooms`     | `hotelId +1, roomNumber +1`                                            | `unique: true`                                        |
| `rooms`     | `hotelId +1, demoSeedKey +1`                                           | `unique: true` with `demoSeedKey` of BSON type string |
| `rooms`     | `hotelId +1, roomStatus +1, roomNumber +1, _id +1`                     | Default                                               |
| `rooms`     | `roomTypeId +1, roomStatus +1`                                         | Default                                               |

| Stable hotel slug                                     | Stable room type slug        | Synthetic room numbers                                                 |
| ----------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| `fairmont-tokyo`                                      | `fairmont-king`              | `DEMO-D256AC56E31A-01`, `DEMO-D256AC56E31A-02`, `DEMO-D256AC56E31A-03` |
| `fairmont-tokyo`                                      | `fairmont-twin`              | `DEMO-5926B115AE5D-01`, `DEMO-5926B115AE5D-02`, `DEMO-5926B115AE5D-03` |
| `pullman-tokyo-tamachi`                               | `superior-king`              | `DEMO-8AC15C20674E-01`, `DEMO-8AC15C20674E-02`, `DEMO-8AC15C20674E-03` |
| `pullman-tokyo-tamachi`                               | `superior-twin`              | `DEMO-368DB83C3E1F-01`, `DEMO-368DB83C3E1F-02`, `DEMO-368DB83C3E1F-03` |
| `pullman-tokyo-tamachi`                               | `deluxe-king`                | `DEMO-F2A53C58B5FD-01`, `DEMO-F2A53C58B5FD-02`, `DEMO-F2A53C58B5FD-03` |
| `swissotel-nankai-osaka`                              | `swiss-select-king`          | `DEMO-7CBCEB0FAC21-01`, `DEMO-7CBCEB0FAC21-02`, `DEMO-7CBCEB0FAC21-03` |
| `swissotel-nankai-osaka`                              | `swiss-select-twin`          | `DEMO-C616C956093F-01`, `DEMO-C616C956093F-02`, `DEMO-C616C956093F-03` |
| `mercure-kyoto-station`                               | `superior-king`              | `DEMO-17C23653C473-01`, `DEMO-17C23653C473-02`, `DEMO-17C23653C473-03` |
| `mercure-kyoto-station`                               | `superior-twin`              | `DEMO-FB8F8DAF3DAB-01`, `DEMO-FB8F8DAF3DAB-02`, `DEMO-FB8F8DAF3DAB-03` |
| `the-savoy-a-fairmont-hotel`                          | `superior-queen`             | `DEMO-E52435CF6D29-01`, `DEMO-E52435CF6D29-02`, `DEMO-E52435CF6D29-03` |
| `the-savoy-a-fairmont-hotel`                          | `deluxe-king`                | `DEMO-B7BF4E1B8AAA-01`, `DEMO-B7BF4E1B8AAA-02`, `DEMO-B7BF4E1B8AAA-03` |
| `sofitel-london-st-james`                             | `classic-queen`              | `DEMO-A28333E3ECF2-01`, `DEMO-A28333E3ECF2-02`, `DEMO-A28333E3ECF2-03` |
| `sofitel-london-st-james`                             | `superior-king`              | `DEMO-BAD25085654B-01`, `DEMO-BAD25085654B-02`, `DEMO-BAD25085654B-03` |
| `the-plaza-a-fairmont-hotel`                          | `plaza-king`                 | `DEMO-E3ACC5BEF216-01`, `DEMO-E3ACC5BEF216-02`, `DEMO-E3ACC5BEF216-03` |
| `the-plaza-a-fairmont-hotel`                          | `grand-luxe-king`            | `DEMO-842876EDA97A-01`, `DEMO-842876EDA97A-02`, `DEMO-842876EDA97A-03` |
| `fairmont-century-plaza-los-angeles-at-beverly-hills` | `fairmont-guestroom`         | `DEMO-9952620923BE-01`, `DEMO-9952620923BE-02`, `DEMO-9952620923BE-03` |
| `fairmont-century-plaza-los-angeles-at-beverly-hills` | `deluxe-sunset-view-king`    | `DEMO-55F6EF8050CC-01`, `DEMO-55F6EF8050CC-02`, `DEMO-55F6EF8050CC-03` |
| `sofitel-munich-bayerpost`                            | `superior-king`              | `DEMO-2D5F99F74D3D-01`, `DEMO-2D5F99F74D3D-02`, `DEMO-2D5F99F74D3D-03` |
| `sofitel-munich-bayerpost`                            | `luxury-king`                | `DEMO-A370C20EFC12-01`, `DEMO-A370C20EFC12-02`, `DEMO-A370C20EFC12-03` |
| `fairmont-hotel-vier-jahreszeiten`                    | `fairmont-garden-view-queen` | `DEMO-212D90FE3BF0-01`, `DEMO-212D90FE3BF0-02`, `DEMO-212D90FE3BF0-03` |
| `fairmont-hotel-vier-jahreszeiten`                    | `deluxe-garden-view-king`    | `DEMO-0842595EC7B8-01`, `DEMO-0842595EC7B8-02`, `DEMO-0842595EC7B8-03` |

After explicit Atlas approval, rerun the dry run against the configured database and verify the hash before applying. The hash covers binding to the selected Atlas hotels, their revision guards, the index plan and all proposed inserts. On a conflict or hash change, stop for review. A failed data transaction rolls back inserts and parent revision changes. Indexes created before a failure remain in place. A fresh dry run will report that changed state and require a new review if writes are still pending. After a successful application, repeat the dry run and check for zero document or index changes.
