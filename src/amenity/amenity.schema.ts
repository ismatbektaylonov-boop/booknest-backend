import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';

export const AmenitySchema = new Schema(
  {
    translations: translationSchema(CATALOG_TEXT),
    amenityName: { type: String, required: true, trim: true },
    amenitySlug: {
      type: String,
      required: true,
      immutable: true,
      unique: true,
    },
    amenityDescription: String,
    amenityIcon: String,
    amenityStatus: {
      type: String,
      enum: CatalogStatus,
      default: CatalogStatus.ACTIVE,
      required: true,
    },
    amenityOrder: {
      type: Number,
      default: 0,
      required: true,
      min: 0,
      max: 100000,
    },
  },
  { timestamps: true, collection: 'amenities' },
);

export const AMENITY_NAME_COLLATION = { locale: 'en', strength: 2 } as const;
AmenitySchema.index(
  { amenityName: 1 },
  { unique: true, collation: AMENITY_NAME_COLLATION },
);
AmenitySchema.index({
  amenityStatus: 1,
  amenityOrder: 1,
  amenityName: 1,
  _id: 1,
});
