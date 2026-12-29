import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { isIanaTimezone } from './city-timezone.js';

export const CitySchema = new Schema(
  {
    translations: translationSchema(CATALOG_TEXT),
    cityName: { type: String, required: true, trim: true },
    citySlug: { type: String, required: true, immutable: true },
    cityDescription: String,
    cityImage: String,
    cityStatus: {
      type: String,
      enum: CatalogStatus,
      default: CatalogStatus.ACTIVE,
      required: true,
    },
    countryId: {
      type: Schema.Types.ObjectId,
      ref: 'Country',
      required: true,
      immutable: true,
    },
    cityLatitude: { type: Number, required: true, min: -90, max: 90 },
    cityLongitude: { type: Number, required: true, min: -180, max: 180 },
    cityTimezone: { type: String, required: true, validate: isIanaTimezone },
    cityFeatured: { type: Boolean, default: false, required: true },
  },
  { timestamps: true, collection: 'cities' },
);

CitySchema.index({ countryId: 1, citySlug: 1 }, { unique: true });
CitySchema.index({ countryId: 1, cityStatus: 1, cityName: 1, _id: 1 });
CitySchema.index({ cityStatus: 1, cityName: 1, _id: 1 });
CitySchema.index({ cityStatus: 1, cityFeatured: 1, cityName: 1, _id: 1 });
