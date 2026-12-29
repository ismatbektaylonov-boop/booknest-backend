import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema } from 'mongoose';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';

export const CategorySchema = new Schema(
  {
    translations: translationSchema(CATALOG_TEXT),
    categoryName: { type: String, required: true, trim: true },
    categorySlug: {
      type: String,
      required: true,
      immutable: true,
      unique: true,
    },
    categoryDescription: String,
    categoryImage: String,
    categoryStatus: {
      type: String,
      enum: CatalogStatus,
      default: CatalogStatus.ACTIVE,
      required: true,
    },
    categoryOrder: {
      type: Number,
      default: 0,
      required: true,
      min: 0,
      max: 100000,
    },
  },
  { timestamps: true, collection: 'categories' },
);

export const CATEGORY_NAME_COLLATION = { locale: 'en', strength: 2 } as const;
CategorySchema.index(
  { categoryName: 1 },
  { unique: true, collation: CATEGORY_NAME_COLLATION },
);
CategorySchema.index({
  categoryStatus: 1,
  categoryOrder: 1,
  categoryName: 1,
  _id: 1,
});
