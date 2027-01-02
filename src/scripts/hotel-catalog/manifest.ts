import { z } from 'zod';
import { marketplaceDestinations, categories } from '../destination-data.js';
import { amenities } from '../amenity-data.js';
import {
  validCoordinates,
  validGallery,
  LOCAL_TIME,
} from '../../hotel/hotel.validation.js';
import verifiedCatalog from './properties.json' with { type: 'json' };

const cleanText = z.string().trim().min(1);
const secureUrl = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
}, 'Expected an HTTPS URL without credentials');

const policySchema = z.strictObject({
  cancellationPolicy: cleanText.max(2000).optional(),
  childPolicy: cleanText.max(2000).optional(),
  petPolicy: cleanText.max(2000).optional(),
  smokingPolicy: cleanText.max(2000).optional(),
  additionalInformation: cleanText.max(2000).optional(),
});

const languageSchema = z.strictObject({
  description: cleanText.max(4000),
  policies: policySchema.optional(),
});

const imageSchema = z.strictObject({
  url: secureUrl,
  alt: cleanText.max(180),
  sortOrder: z.int().min(0).max(1000),
  isCover: z.boolean(),
  source: secureUrl,
  author: cleanText,
  license: cleanText,
  licenseUrl: secureUrl,
  attribution: cleanText,
  verifiedOn: z.iso.date(),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  width: z.int().positive(),
  height: z.int().positive(),
});

const propertySchema = z
  .strictObject({
    country: cleanText,
    city: cleanText,
    category: cleanText,
    name: cleanText.max(120),
    slug: z
      .string()
      .max(180)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    website: secureUrl,
    sources: z.strictObject({
      property: secureUrl,
      coordinates: secureUrl,
      classification: secureUrl.optional(),
      policies: secureUrl,
    }),
    verifiedOn: z.iso.date(),
    address: cleanText.max(300),
    coordinates: z.tuple([z.number(), z.number()]).refine(validCoordinates),
    stars: z.int().min(1).max(5).optional(),
    checkIn: z.string().regex(LOCAL_TIME).optional(),
    checkOut: z.string().regex(LOCAL_TIME).optional(),
    amenities: z.array(cleanText).max(40),
    unmappedAmenities: z.array(cleanText),
    text: z.strictObject({
      en: languageSchema,
      uz: languageSchema,
      ko: languageSchema,
      ru: languageSchema,
      ja: languageSchema,
    }),
    images: z.array(imageSchema).refine(validGallery),
    photos: z.strictObject({
      reviewed: z.array(secureUrl).min(1),
      limitation: cleanText,
    }),
  })
  .superRefine((hotel, context) => {
    if (
      (hotel.stars !== undefined) !==
      (hotel.sources.classification !== undefined)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['stars'],
        message: 'A verified classification needs its source URL',
      });
    }

    const country = marketplaceDestinations.find(
      ({ code }) => code === hotel.country,
    );
    if (!country?.cities.some(([, slug]) => slug === hotel.city)) {
      context.addIssue({
        code: 'custom',
        path: ['city'],
        message: 'Unknown city or city outside the selected country',
      });
    }

    if (!categories.some(([, slug]) => slug === hotel.category)) {
      context.addIssue({
        code: 'custom',
        path: ['category'],
        message: 'Unknown category',
      });
    }

    const uniqueAmenities = new Set(hotel.amenities);
    if (
      uniqueAmenities.size !== hotel.amenities.length ||
      hotel.amenities.some((key) => !amenities.some(([, slug]) => slug === key))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['amenities'],
        message: 'Amenities must be distinct catalog slugs',
      });
    }

    const policyFields = Object.keys(hotel.text.en.policies ?? {})
      .sort((left, right) => left.localeCompare(right))
      .join(',');
    for (const [locale, text] of Object.entries(hotel.text)) {
      if (
        Object.keys(text.policies ?? {})
          .sort((left, right) => left.localeCompare(right))
          .join(',') !== policyFields
      ) {
        context.addIssue({
          code: 'custom',
          path: ['text', locale],
          message: 'Provide translations for every verified policy',
        });
      }
    }

    if (
      hotel.images.some((image) => image.isCover && image.width <= image.height)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['images'],
        message: 'Cover images must be landscape',
      });
    }
  });

export type VerifiedHotel = z.infer<typeof propertySchema>;

export function loadHotelManifest(
  data: unknown = verifiedCatalog,
): VerifiedHotel[] {
  const hotels = z.array(propertySchema).length(50).parse(data);
  if (
    new Set(hotels.map(({ slug }) => slug)).size !== hotels.length ||
    new Set(hotels.map(({ website }) => website)).size !== hotels.length
  ) {
    throw new Error(
      'The hotel manifest has duplicate slugs or official websites',
    );
  }
  for (const { code } of marketplaceDestinations) {
    if (hotels.filter(({ country }) => country === code).length !== 5) {
      throw new Error(
        `The hotel manifest must contain five hotels for ${code}`,
      );
    }
  }
  return hotels;
}
