import { parsePublicMediaPath } from '../../media/media-path.js';
import { z } from 'zod';
import type { VerifiedHotel } from './manifest.js';
import verifiedPhotography from './photography.json' with { type: 'json' };

export const secureMediaUrl = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = URL.parse(value);
  return !!url && !url.username && !url.password && !url.port;
}, 'Expected an HTTPS URL without credentials or a custom port');
const stableAssetUrl = secureMediaUrl.refine((value) => {
  const url = URL.parse(value);
  return !!url && !url.search && !url.hash;
}, 'Expected a permanent asset URL without a query or fragment');
const contentType = z.enum([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const displayText = z.string().trim().min(1).max(500);
const dimensions = {
  width: z.int().min(1).max(30000),
  height: z.int().min(1).max(30000),
  contentType,
};
const photoSchema = z
  .strictObject({
    hotelKey: z.string().min(1).max(180),
    hotelSlug: z.string().min(1).max(180),
    originalUrl: stableAssetUrl,
    originalSha256: digest,
    sourcePage: secureMediaUrl,
    author: displayText,
    license: displayText,
    licenseUrl: secureMediaUrl,
    attribution: displayText,
    subjectEvidence: displayText,
    alt: z.string().trim().min(1).max(180),
    role: z.enum(['cover', 'gallery']),
    verifiedOn: z.iso.date(),
    ...dimensions,
    delivery: z
      .strictObject({
        url: z.union([
          stableAssetUrl,
          z.string().refine((value) => !!parsePublicMediaPath(value)),
        ]),
        bundleFile: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\/[0-9]+\.webp$/)
          .optional(),
        sha256: digest,
        bytes: z
          .int()
          .min(32)
          .max(8 * 1024 * 1024),
        ...dimensions,
      })
      .optional(),
  })
  .superRefine((photo, ctx) => {
    const license = URL.parse(photo.licenseUrl);
    if (!license) return;
    const match = /^\/licenses\/(by|by-sa)\/(2\.0|2\.5|3\.0|4\.0)\/?$/.exec(
      license.pathname,
    );
    const label = match
      ? 'CC ' + match[1].toUpperCase() + ' ' + match[2]
      : /^\/publicdomain\/zero\/1\.0\/?$/.test(license.pathname)
        ? 'CC0'
        : null;
    if (
      license.hostname !== 'creativecommons.org' ||
      !label ||
      label !== photo.license
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['licenseUrl'],
        message: 'Expected a matching commercial reuse and adaptation license',
      });
    }
    if (
      photo.role === 'cover' &&
      (photo.width <= photo.height ||
        (photo.delivery && photo.delivery.width <= photo.delivery.height))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['role'],
        message: 'A cover must be landscape',
      });
    }
  });
export type VerifiedPhoto = z.infer<typeof photoSchema>;
export type MediaDelivery = NonNullable<VerifiedPhoto['delivery']>;

export function canonicalMediaUrl(value: string) {
  if (parsePublicMediaPath(value)) return value;
  const url = URL.parse(value);
  if (!url) return value;
  url.hash = '';
  return url.href.replace(/%[a-f0-9]{2}/gi, (match) => {
    const char = String.fromCharCode(parseInt(match.slice(1), 16));
    return /[a-z0-9._~-]/i.test(char) ? char : match.toUpperCase();
  });
}

export function loadMediaManifest(
  catalog: VerifiedHotel[],
  data: unknown = verifiedPhotography,
) {
  const photos = z.array(photoSchema).max(1000).parse(data);
  const hotels = new Map(catalog.map((hotel) => [hotel.slug, hotel]));
  const urls = new Set(
    catalog.flatMap((hotel) =>
      hotel.images.map(({ url }) => canonicalMediaUrl(url)),
    ),
  );
  const sources = new Set(
    catalog.flatMap((hotel) =>
      hotel.images.map(({ source }) => canonicalMediaUrl(source)),
    ),
  );
  const covers = new Set<string>();
  const originals = new Set<string>();
  const delivered = new Set<string>();
  for (const photo of photos) {
    if (photo.hotelKey !== photo.hotelSlug || !hotels.has(photo.hotelKey)) {
      throw new Error(
        'Photography has an unknown or mismatched catalog identity',
      );
    }
    const original = canonicalMediaUrl(photo.originalUrl);
    const source = canonicalMediaUrl(photo.sourcePage);
    if (
      urls.has(original) ||
      sources.has(source) ||
      originals.has(photo.originalSha256)
    )
      throw new Error('Duplicate photography source');
    urls.add(original);
    originals.add(photo.originalSha256);
    sources.add(source);
    if (photo.delivery) {
      const local = parsePublicMediaPath(photo.delivery.url);
      if (
        local &&
        (local.area !== 'hotels' ||
          local.owner !== photo.hotelSlug ||
          local.contentType !== photo.delivery.contentType ||
          !photo.delivery.bundleFile?.startsWith(photo.hotelSlug + '/'))
      ) {
        throw new Error(
          'Local delivery does not match the hotel, file format, or bundle',
        );
      }
      const delivery = canonicalMediaUrl(photo.delivery.url);
      if (urls.has(delivery) || delivered.has(photo.delivery.sha256))
        throw new Error('Duplicate delivery URL or original hotlink');
      urls.add(delivery);
      delivered.add(photo.delivery.sha256);
    }
    if (photo.role === 'cover') {
      if (
        covers.has(photo.hotelKey) ||
        hotels.get(photo.hotelKey)?.images.some(({ isCover }) => isCover)
      )
        throw new Error('Multiple preferred covers for a hotel');
      covers.add(photo.hotelKey);
    }
  }
  return photos;
}

export function approvedMediaOrigin(value: string | undefined) {
  if (!value) return;
  const url = new URL(stableAssetUrl.parse(value));
  if (
    url.pathname !== '/' ||
    !url.hostname.includes('.') ||
    /^(?:\d|\[)/.test(url.hostname) ||
    /\.(?:localhost|local|internal)$/.test(url.hostname) ||
    /(?:^|\.)(?:wikimedia\.org|flickr\.com|staticflickr\.com)$/.test(
      url.hostname,
    )
  ) {
    throw new Error('Expected a dedicated HTTPS media origin');
  }
  return url.origin;
}
