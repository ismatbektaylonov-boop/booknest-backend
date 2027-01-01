import { CATALOG_TEXT, translationSchema } from '../i18n/translated-text.js';
import { Schema, type InferSchemaType, type Types } from 'mongoose';
import { validGallery } from '../hotel/hotel.validation.js';
import { ROOM_CURRENCIES } from './room-currencies.js';
import { BedType, RoomTypeStatus } from './room-type.enums.js';
import { MAX_GUESTS, validMinorAmount } from './room-type.validation.js';

const BedSchema = new Schema(
  {
    bedType: { type: String, enum: BedType, required: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      validate: Number.isInteger,
    },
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

export const RoomTypeSchema = new Schema(
  {
    translations: translationSchema(CATALOG_TEXT),
    hotelId: {
      type: Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
      immutable: true,
    },
    isDemo: { type: Boolean, immutable: true },
    demoSeedKey: { type: String, immutable: true },
    roomTypeName: { type: String, trim: true, required: true, maxlength: 120 },
    roomTypeSlug: { type: String, required: true, immutable: true },
    roomDescription: { type: String, trim: true, maxlength: 4000 },
    roomSize: { type: Number, required: true, min: 1, max: 10000 },
    roomMaxAdults: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_GUESTS,
      validate: Number.isInteger,
    },
    roomMaxChildren: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_GUESTS - 1,
      validate: Number.isInteger,
    },
    roomMaxGuests: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_GUESTS,
      validate: Number.isInteger,
    },
    roomBeds: {
      type: [BedSchema],
      required: true,
      validate: (beds: { bedType: BedType }[]) =>
        beds.length > 0 &&
        beds.length === new Set(beds.map((bed) => bed.bedType)).size,
    },
    roomBasePrice: { type: Number, required: true, validate: validMinorAmount },
    roomCurrency: { type: String, required: true, enum: ROOM_CURRENCIES },
    roomImages: { type: [ImageSchema], default: [], validate: validGallery },
    roomAmenities: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Amenity' }],
      default: [],
    },
    roomStatus: {
      type: String,
      enum: RoomTypeStatus,
      default: RoomTypeStatus.DRAFT,
      required: true,
    },
  },
  { timestamps: true, collection: 'roomtypes' },
);

RoomTypeSchema.index({ hotelId: 1, roomTypeSlug: 1 }, { unique: true });
RoomTypeSchema.index({ hotelId: 1, roomStatus: 1, roomTypeName: 1, _id: 1 });
RoomTypeSchema.index({
  hotelId: 1,
  roomStatus: 1,
  roomCurrency: 1,
  roomBasePrice: 1,
  _id: 1,
});
RoomTypeSchema.index({ roomAmenities: 1, roomStatus: 1 });

export type RoomTypeRecord = InferSchemaType<typeof RoomTypeSchema> & {
  _id: Types.ObjectId;
};
