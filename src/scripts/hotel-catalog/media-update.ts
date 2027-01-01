import { parsePublicMediaPath } from '../../media/media-path.js';
import type { LocalMediaStorage } from '../../media/local-media.storage.js';
import { createHash } from 'node:crypto';
import type { mongo } from 'mongoose';
import { CatalogStatus } from '../../common/catalog/catalog.dto.js';
import { HotelStatus } from '../../hotel/hotel.enums.js';
import type { HotelRecord } from '../../hotel/hotel.schema.js';
import {
  hotelPublicationIssues,
  MAX_HOTEL_IMAGES,
  validGallery,
} from '../../hotel/hotel.validation.js';
import { loadHotelManifest } from './manifest.js';
import {
  approvedMediaOrigin,
  canonicalMediaUrl,
  loadMediaManifest,
  type MediaDelivery,
} from './media-manifest.js';
import { probeMediaDelivery } from './media-probe.js';

type HotelImage = Pick<
  HotelRecord['hotelImages'][number],
  'url' | 'alt' | 'sortOrder' | 'isCover'
>;
type MediaHotel = Omit<HotelRecord, 'hotelImages'> & {
  hotelImages: HotelImage[];
};
type Ref = { _id: HotelRecord['_id'] };
type MediaOptions = {
  manifest?: unknown;
  origin?: string;
  storage?: LocalMediaStorage;
  apply?: boolean;
  expectedPlan?: string;
  probe?: (asset: MediaDelivery) => Promise<boolean>;
};

export async function runHotelMediaUpdate(
  db: mongo.Db,
  options: MediaOptions = {},
) {
  const catalog = loadHotelManifest();
  const photos = loadMediaManifest(catalog, options.manifest);
  const origin = approvedMediaOrigin(options.origin);
  const probe = options.probe ?? probeMediaDelivery;
  if (options.apply && !/^[a-f0-9]{64}$/.test(options.expectedPlan ?? '')) {
    throw new Error('Apply requires the dry-run plan hash');
  }
  const hotels = db.collection<MediaHotel>('hotels');
  const keys = catalog.map(({ slug }) => slug);
  const [records, countries, cities, categories, amenities, managers] =
    await Promise.all([
      hotels
        .find({
          $or: [
            { hotelCatalogKey: { $in: keys } },
            { hotelSlug: { $in: keys } },
          ],
        })
        .toArray(),
      db
        .collection<
          Ref & { countryCode: string; countryStatus: CatalogStatus }
        >('countries')
        .find({}, { projection: { countryCode: 1, countryStatus: 1 } })
        .toArray(),
      db
        .collection<
          Ref & {
            countryId: Ref['_id'];
            citySlug: string;
            cityStatus: CatalogStatus;
          }
        >('cities')
        .find({}, { projection: { countryId: 1, citySlug: 1, cityStatus: 1 } })
        .toArray(),
      db
        .collection<Ref & { categoryStatus: CatalogStatus }>('categories')
        .find({}, { projection: { categoryStatus: 1 } })
        .toArray(),
      db
        .collection<Ref & { amenityStatus: CatalogStatus }>('amenities')
        .find({}, { projection: { amenityStatus: 1 } })
        .toArray(),
      db
        .collection<Ref>('members')
        .find(
          { memberRole: 'MANAGER', memberStatus: 'ACTIVE' },
          { projection: { _id: 1 } },
        )
        .toArray(),
    ]);

  const associated = new Map<string, Set<string>>();
  for (const record of records) {
    for (const { url } of record.hotelImages ?? []) {
      const normalized = canonicalMediaUrl(url);
      const owners = associated.get(normalized) ?? new Set<string>();
      owners.add(record.hotelSlug);
      associated.set(normalized, owners);
    }
  }
  const updates: {
    slug: string;
    id: Ref['_id'];
    revision: number;
    before: HotelImage[];
    after: HotelImage[];
    checksums: string[];
  }[] = [];
  const plans = [];
  for (const hotel of catalog) {
    const candidates = photos.filter(({ hotelKey }) => hotelKey === hotel.slug);
    const matching = records.filter(
      (row) =>
        row.hotelCatalogKey === hotel.slug || row.hotelSlug === hotel.slug,
    );
    const country = countries.find(
      ({ countryCode }) => countryCode === hotel.country,
    );
    const city = cities.find(
      (row) =>
        row.citySlug === hotel.city && row.countryId.equals(country?._id),
    );
    const row = matching[0];
    const conflicts: string[] = [];
    const blockers: string[] = [];
    const current = row?.hotelImages ?? [];
    const proposed: HotelImage[] = [...current];
    const originalCover = hotel.images.some(({ isCover }) => isCover);
    if (
      !row ||
      matching.length !== 1 ||
      row.hotelCatalogKey !== hotel.slug ||
      row.hotelSlug !== hotel.slug ||
      !row.countryId.equals(country?._id) ||
      !row.cityId.equals(city?._id)
    ) {
      conflicts.push(
        'Catalog key, slug, or destination does not match one hotel',
      );
    } else if (row.hotelStatus !== HotelStatus.DRAFT) {
      conflicts.push('Hotel is outside DRAFT status');
    } else if (
      !validGallery(current) ||
      new Set(current.map(({ url }) => canonicalMediaUrl(url))).size !==
        current.length
    ) {
      conflicts.push(
        'Existing gallery has duplicate images, multiple covers, or too many entries',
      );
    }

    const annotations = new Map<string, { width: number; height: number }>(
      hotel.images.map((image) => [canonicalMediaUrl(image.url), image]),
    );
    for (const photo of candidates) {
      if (photo.delivery)
        annotations.set(canonicalMediaUrl(photo.delivery.url), photo.delivery);
    }
    const currentUrls = new Set(
      current.map(({ url }) => canonicalMediaUrl(url)),
    );
    for (const image of current) {
      if (!parsePublicMediaPath(image.url)) continue;
      const recorded = candidates.find(
        ({ delivery }) => delivery?.url === image.url,
      )?.delivery;
      const valid = recorded
        ? await options.storage?.verify(image.url, recorded)
        : await options.storage?.read(image.url);
      if (!valid)
        conflicts.push(
          'Existing local media is missing, broken, or has a different checksum',
        );
    }
    const available = candidates.filter(
      (item) =>
        item.delivery &&
        !currentUrls.has(canonicalMediaUrl(item.originalUrl)) &&
        !currentUrls.has(canonicalMediaUrl(item.delivery.url)),
    );
    if (!conflicts.length && available.length) {
      if (!current.some(({ isCover }) => isCover) && originalCover) {
        conflicts.push('Existing cover was edited or removed');
      } else {
        let sortOrder = Math.max(
          -1,
          ...current.map((image) => image.sortOrder),
        );
        for (const photo of available) {
          const delivery = photo.delivery!;
          if (
            [photo.originalUrl, delivery.url].some((url) =>
              Array.from(associated.get(canonicalMediaUrl(url)) ?? []).some(
                (slug) => slug !== hotel.slug,
              ),
            )
          ) {
            conflicts.push('Image is already associated with another hotel');
            break;
          }
          const local = parsePublicMediaPath(delivery.url);
          if (!local && (!origin || new URL(delivery.url).origin !== origin)) {
            conflicts.push('Delivery is outside the approved media origin');
            break;
          }
          const verified = local
            ? await options.storage?.verify(delivery.url, delivery)
            : await probe(delivery);
          if (!verified) {
            conflicts.push(
              local
                ? 'Local delivery file is missing, broken, or has a different checksum'
                : 'Delivery URL did not return the expected image format',
            );
            break;
          }
          proposed.push({
            url: delivery.url,
            alt: photo.alt,
            sortOrder: ++sortOrder,
            isCover:
              photo.role === 'cover' &&
              !proposed.some(({ isCover }) => isCover),
          });
        }
        if (
          proposed.length > MAX_HOTEL_IMAGES ||
          sortOrder > 1000 ||
          (!proposed.some(({ isCover }) => isCover) &&
            available.some(({ role }) => role === 'cover'))
        ) {
          conflicts.push(
            'Gallery capacity or cover constraint would be exceeded',
          );
        }
      }
    }
    const gallery = conflicts.length ? current : proposed;
    const cover = gallery.find(({ isCover }) => isCover);
    const evidence = cover && annotations.get(canonicalMediaUrl(cover.url));
    const verifiedCover = Boolean(evidence && evidence.width > evidence.height);
    const galleryCount = gallery.filter(
      ({ isCover, url }) => !isCover && annotations.has(canonicalMediaUrl(url)),
    ).length;
    const readiness = row
      ? hotelPublicationIssues({ ...row, hotelImages: gallery })
      : ['Hotel draft missing'];
    if (
      row &&
      (country?.countryStatus !== CatalogStatus.ACTIVE ||
        city?.cityStatus !== CatalogStatus.ACTIVE ||
        !categories.some(
          (category) =>
            category._id.equals(row.categoryId) &&
            category.categoryStatus === CatalogStatus.ACTIVE,
        ) ||
        row.hotelAmenities.some(
          (id) =>
            !amenities.some(
              (amenity) =>
                amenity._id.equals(id) &&
                amenity.amenityStatus === CatalogStatus.ACTIVE,
            ),
        ) ||
        (row.managerId &&
          !managers.some((manager) => manager._id.equals(row.managerId))))
    )
      readiness.push(
        'Publication requires active references and an active assigned manager',
      );
    if (!verifiedCover)
      blockers.push('Verified landscape cover missing from proposed gallery');
    if (galleryCount < 4)
      blockers.push('Fewer than four additional verified gallery images');
    if (candidates.some(({ delivery }) => !delivery))
      blockers.push('New licensed photographs await approved image hosting');
    if (!conflicts.length && row && gallery.length !== current.length) {
      updates.push({
        slug: hotel.slug,
        id: row._id,
        revision: row.revision,
        before: current,
        after: gallery,
        checksums: available.map(({ delivery }) => delivery!.sha256),
      });
    }
    plans.push({
      country: hotel.country,
      slug: hotel.slug,
      status: row?.hotelStatus ?? null,
      existingVerified: hotel.images.filter(({ url }) =>
        currentUrls.has(canonicalMediaUrl(url)),
      ).length,
      newVerified: candidates.length,
      awaitingDelivery: candidates.filter(({ delivery }) => !delivery).length,
      imagesToAdd: gallery.length - current.length,
      proposedImages: gallery.slice(current.length),
      verifiedCover,
      verifiedGalleryImages: galleryCount,
      backendReady: readiness.length === 0 && conflicts.length === 0,
      readiness,
      blockers,
      conflicts,
    });
  }

  const planHash = createHash('sha256')
    .update(JSON.stringify({ database: db.databaseName, updates }))
    .digest('hex');
  const conflicts = plans.filter((plan) => plan.conflicts.length > 0).length;
  const result = {
    mode: options.apply ? 'apply' : 'dry-run',
    database: db.databaseName,
    planHash,
    conflicts,
    matched: plans.filter(({ status }) => status !== null).length,
    draftCount: plans.filter(({ status }) => status === HotelStatus.DRAFT)
      .length,
    updated: 0,
    pendingUpdates: updates.length,
    plans,
  };
  if (!options.apply || conflicts || !updates.length) return result;
  if (planHash !== options.expectedPlan)
    throw new Error('The reviewed media plan changed');
  await db.client.withSession(async (session) => {
    await session.withTransaction(
      async () => {
        for (const update of updates) {
          const { id, slug, revision, before, after } = update;
          const saved = await hotels.updateOne(
            {
              _id: id,
              hotelCatalogKey: slug,
              hotelSlug: slug,
              hotelStatus: HotelStatus.DRAFT,
              revision,
              hotelImages: { $eq: before },
            },
            {
              $set: { hotelImages: after, updatedAt: new Date() },
              $inc: { revision: 1 },
            },
            { session },
          );
          if (saved.modifiedCount !== 1)
            throw new Error('Hotel media changed during apply');
        }
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  });
  result.updated = updates.length;
  return result;
}
