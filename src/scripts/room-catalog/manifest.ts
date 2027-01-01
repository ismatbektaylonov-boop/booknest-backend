import { z } from 'zod';
import { createHash } from 'node:crypto';
import { BedType } from '../../room-type/room-type.enums.js';
import { currencyMinorUnits } from '../../room-type/room-currencies.js';
import {
  validCapacity,
  validMinorAmount,
} from '../../room-type/room-type.validation.js';
import { parsePublicMediaPath } from '../../media/media-path.js';
import { IMAGE_TYPES } from '../../media/media-path.js';
import { loadHotelManifest } from '../hotel-catalog/manifest.js';
import rows from './rooms.json' with { type: 'json' };

const text = z.string().trim().min(1).max(500);
const slug = z
  .string()
  .max(180)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const url = z.url({ protocol: /^https$/ }).refine((value) => {
  const parsed = URL.parse(value);
  return parsed && !parsed.username && !parsed.password;
});
const count = z.int().min(1).max(20);
const price = z.int().refine(validMinorAmount);
const digest = z.string().regex(/^[a-f0-9]{64}$/);

const photo = z
  .strictObject({
    url: z.string(),
    source: url,
    original: url,
    author: text,
    license: url,
    attribution: text,
    verifiedOn: z.iso.date(),
    alt: text.max(180),
    width: z.int().positive(),
    height: z.int().positive(),
    isCover: z.boolean(),
    bytes: z
      .int()
      .min(32)
      .max(8 * 1024 * 1024),
    sha256: digest,
    contentType: z.enum(Object.values(IMAGE_TYPES)),
  })
  .refine(({ license, isCover, width, height }) => {
    const terms = new URL(license);
    return (
      terms.hostname === 'creativecommons.org' &&
      /^\/(?:publicdomain\/zero\/1\.0|licenses\/by(?:-sa)?\/(?:1\.0|2\.[05]|3\.0|4\.0))\/?$/.test(
        terms.pathname,
      ) &&
      (!isCover || width > height)
    );
  });

const room = z.strictObject({
  hotel: slug,
  slug,
  name: text.max(120),
  size: z.number().min(1).max(10000),
  sizeNote: text.optional(),
  beds: z
    .array(z.strictObject({ bedType: z.enum(BedType), quantity: count }))
    .min(1)
    .max(8),
  occupancy: z.strictObject({
    total: count.optional(),
    adults: count.optional(),
    children: z.int().min(0).max(19).optional(),
    note: text.optional(),
  }),
  amenities: z.array(slug).max(20),
  descriptions: z.strictObject({
    en: text,
    uz: text,
    ko: text,
    ru: text,
    ja: text,
  }),
  sources: z.array(url).min(1).max(8),
  verifiedOn: z.iso.date(),
  currency: z.string().refine((code) => currencyMinorUnits(code) !== undefined),
  demoPrice: price,
  photos: z.array(photo).max(20),
});
export type ResearchedRoom = z.infer<typeof room>;

// When the hotel publishes only total occupancy, the demo allows one adult.
// A child place is included only in a verified adult/child combination.
export function demoCapacity({
  total,
  adults,
  children,
}: ResearchedRoom['occupancy']) {
  const roomMaxAdults = adults ?? 1;
  const roomMaxChildren = adults === undefined ? 0 : (children ?? 0);
  return {
    roomMaxAdults,
    roomMaxChildren,
    roomMaxGuests: Math.min(total ?? 20, roomMaxAdults + roomMaxChildren),
  };
}

export function demoRoomNumber(hotel: string, room: string, slot: number) {
  const digest = createHash('sha256')
    .update(hotel + '/' + room)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return `DEMO-${digest}-${String(slot).padStart(2, '0')}`;
}

export function loadRoomManifest(input: unknown = rows) {
  const rooms = z.array(room).min(1).max(30).parse(input);
  const hotelSlugs = new Set(loadHotelManifest().map(({ slug }) => slug));
  const keys = new Set<string>();
  const assets = new Set<string>();
  for (const row of rooms) {
    const key = row.hotel + '/' + row.slug;
    if (
      !hotelSlugs.has(row.hotel) ||
      keys.has(key) ||
      !validCapacity(demoCapacity(row.occupancy)) ||
      new Set(row.beds.map(({ bedType }) => bedType)).size !==
        row.beds.length ||
      new Set(row.amenities).size !== row.amenities.length ||
      row.photos.filter(({ isCover }) => isCover).length > 1
    ) {
      throw new Error('Invalid or duplicated room catalog entry');
    }
    keys.add(key);
    for (const file of row.photos) {
      const path = parsePublicMediaPath(file.url);
      if (
        path?.area !== 'rooms' ||
        path.owner !== row.hotel ||
        path.roomType !== row.slug ||
        file.contentType !== path.contentType ||
        assets.has(file.url) ||
        assets.has(file.sha256)
      ) {
        throw new Error(
          'Room photo does not match its property or is duplicated',
        );
      }
      assets.add(file.url);
      assets.add(file.sha256);
    }
  }
  return rooms;
}
