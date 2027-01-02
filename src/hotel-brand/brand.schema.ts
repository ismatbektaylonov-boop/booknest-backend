import { Schema, type InferSchemaType, type Types } from 'mongoose';
import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import {
  BrandStatus,
  HospitalityMediaCategory,
  HospitalityMediaProvenance,
  HotelExperienceKind,
} from './brand.enums.js';

export const BRAND_TEXT = [
  ...CATALOG_TEXT,
  'shortDescription',
  'tagline',
  'story',
  'philosophy',
  'disclosure',
] as const;
export const BRANCH_TEXT = ['architecture', 'interior', 'disclosure'] as const;

const palette = { type: String, required: true, match: /^#[a-fA-F0-9]{6}$/ };

const BrandDesignSchema = new Schema(
  {
    background: palette,
    secondary: palette,
    primary: palette,
    accent: palette,
    text: palette,
  },
  { _id: false },
);

export const HospitalityMediaSchema = new Schema(
  {
    url: { type: String, required: true },
    alt: { type: String, required: true },
    category: { type: String, enum: HospitalityMediaCategory, required: true },
    provenance: {
      type: String,
      enum: HospitalityMediaProvenance,
      required: true,
    },
    credit: { type: String, required: true },
    sourceUrl: String,
    licenseUrl: String,
    sha256: String,
  },
  { _id: false },
);

export const HotelExperienceSchema = new Schema(
  {
    kind: { type: String, enum: HotelExperienceKind, required: true },
    title: { type: String, required: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 4000 },
    translations: translationSchema(CATALOG_TEXT),
    media: { type: [HospitalityMediaSchema], default: [] },
  },
  { _id: false },
);

export const HotelBranchSchema = new Schema(
  {
    slug: { type: String, required: true },
    flagship: { type: Boolean, required: true },
    displayOrder: { type: Number, required: true, min: 0, max: 1000 },
    architecture: { type: String, required: true, maxlength: 1000 },
    interior: { type: String, required: true, maxlength: 1000 },
    disclosure: { type: String, required: true, maxlength: 500 },
    translations: translationSchema(BRANCH_TEXT),
  },
  { _id: false },
);

export const HotelBrandSchema = new Schema(
  {
    slug: { type: String, required: true, immutable: true, unique: true },
    name: { type: String, required: true, maxlength: 120 },
    shortDescription: { type: String, required: true, maxlength: 350 },
    description: { type: String, required: true, maxlength: 4000 },
    tagline: { type: String, required: true, maxlength: 180 },
    story: { type: String, required: true, maxlength: 4000 },
    philosophy: { type: String, required: true, maxlength: 1000 },
    disclosure: { type: String, maxlength: 500 },
    isFictional: { type: Boolean, required: true, immutable: true },
    status: {
      type: String,
      enum: BrandStatus,
      default: BrandStatus.DRAFT,
      required: true,
    },
    translations: translationSchema(BRAND_TEXT),
    media: { type: [HospitalityMediaSchema], default: [] },
    design: { type: BrandDesignSchema, required: true },
  },
  { timestamps: true, collection: 'hotelbrands', versionKey: 'revision' },
);

HotelBrandSchema.index({ status: 1, name: 1, _id: 1 });

export type HotelBrandRecord = InferSchemaType<typeof HotelBrandSchema> & {
  _id: Types.ObjectId;
  revision: number;
};
