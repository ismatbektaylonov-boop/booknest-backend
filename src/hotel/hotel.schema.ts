import { HOTEL_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema, type InferSchemaType, type Types } from 'mongoose';
import {
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import {
  HotelBranchSchema,
  HotelExperienceSchema,
} from '../hotel-brand/brand.schema.js';
import { HotelStatus } from './hotel.enums.js';
import {
  LOCAL_TIME,
  validCoordinates,
  validGallery,
} from './hotel.validation.js';

const LocationSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: { type: [Number], required: true, validate: validCoordinates },
  },
  { _id: false },
);

const ImageSchema = new Schema(
  {
    url: { type: String, required: true },
    alt: { type: String, required: true },
    sortOrder: { type: Number, min: 0, max: 1000, required: true },
    isCover: { type: Boolean, required: true },
  },
  { _id: false },
);

const PoliciesSchema = new Schema(
  {
    cancellationPolicy: String,
    childPolicy: String,
    petPolicy: String,
    smokingPolicy: String,
    additionalInformation: String,
  },
  { _id: false },
);

export const HotelSchema = new Schema(
  {
    translations: translationSchema(HOTEL_TEXT),
    hotelName: { type: String, required: true, trim: true, maxlength: 120 },
    hotelSlug: { type: String, required: true, unique: true, immutable: true },
    hotelDescription: String,
    hotelStatus: {
      type: String,
      enum: HotelStatus,
      default: HotelStatus.DRAFT,
      required: true,
    },
    hotelCatalogKey: { type: String, immutable: true },
    propertyClassification: { type: String, enum: PropertyClassification },
    brandId: { type: Schema.Types.ObjectId, ref: 'HotelBrand' },
    branch: { type: HotelBranchSchema },
    experienceSections: { type: [HotelExperienceSchema], default: undefined },
    locationPrecision: { type: String, enum: LocationPrecision },
    hotelLocationSource: String,
    hotelStars: {
      type: Number,
      required(this: { hotelStatus?: HotelStatus }) {
        return this.hotelStatus === HotelStatus.ACTIVE;
      },
      min: 1,
      max: 5,
      validate: Number.isInteger,
    },
    countryId: { type: Schema.Types.ObjectId, ref: 'Country', required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    managerId: { type: Schema.Types.ObjectId, ref: 'Member', default: null },
    hotelAddress: String,
    hotelLocation: { type: LocationSchema, default: null },
    hotelImages: { type: [ImageSchema], default: [], validate: validGallery },
    hotelAmenities: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Amenity' }],
      default: [],
    },
    hotelEmail: String,
    hotelPhone: String,
    hotelWebsite: String,
    hotelCheckIn: { type: String, match: LOCAL_TIME },
    hotelCheckOut: { type: String, match: LOCAL_TIME },
    hotelPolicies: { type: PoliciesSchema, default: null },
    hotelFeatured: { type: Boolean, default: false, required: true },
  },
  { timestamps: true, collection: 'hotels', versionKey: 'revision' },
);

// The two partial unique indexes protect branch identity and the sole flagship.
HotelSchema.index(
  { brandId: 1, 'branch.slug': 1 },
  {
    unique: true,
    partialFilterExpression: {
      brandId: { $type: 'objectId' },
      'branch.slug': { $type: 'string' },
    },
  },
);
HotelSchema.index(
  { brandId: 1, 'branch.flagship': 1 },
  {
    unique: true,
    partialFilterExpression: {
      brandId: { $type: 'objectId' },
      'branch.flagship': true,
    },
  },
);
HotelSchema.index({
  brandId: 1,
  hotelStatus: 1,
  'branch.displayOrder': 1,
  _id: 1,
});
HotelSchema.index({ hotelLocation: '2dsphere' });
HotelSchema.index({ hotelStatus: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ hotelStatus: 1, hotelFeatured: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ countryId: 1, hotelStatus: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ cityId: 1, hotelStatus: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ categoryId: 1, hotelStatus: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ managerId: 1, hotelStatus: 1, createdAt: -1, _id: -1 });
HotelSchema.index({ hotelAmenities: 1, hotelStatus: 1 });

export type HotelRecord = InferSchemaType<typeof HotelSchema> & {
  _id: Types.ObjectId;
  revision: number;
};
