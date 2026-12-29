import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { COUNTRY_CODES, CURRENCY_CODES } from './country-codes.js';

export const CountrySchema = new Schema(
  {
    translations: translationSchema(CATALOG_TEXT),
    countryName: { type: String, required: true, trim: true },
    countrySlug: {
      type: String,
      required: true,
      immutable: true,
      unique: true,
    },
    countryDescription: String,
    countryImage: String,
    countryStatus: {
      type: String,
      enum: CatalogStatus,
      default: CatalogStatus.ACTIVE,
      required: true,
    },
    countryCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      unique: true,
      immutable: true,
      enum: COUNTRY_CODES,
    },
    countryCurrency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      enum: CURRENCY_CODES,
    },
    countryFeatured: { type: Boolean, default: false, required: true },
  },
  { timestamps: true, collection: 'countries' },
);

CountrySchema.index({ countryStatus: 1, countryName: 1, _id: 1 });
CountrySchema.index({
  countryStatus: 1,
  countryFeatured: 1,
  countryName: 1,
  _id: 1,
});
