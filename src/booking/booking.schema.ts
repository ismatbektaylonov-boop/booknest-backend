import { registerEnumType } from '@nestjs/graphql';
import { Schema, type InferSchemaType, type Types } from 'mongoose';
import { translationSchema } from '../i18n/translated-text.js';
import { ROOM_CURRENCIES } from '../room-type/room-currencies.js';
import { validMinorAmount } from '../room-type/room-type.validation.js';

export enum BookingStatus {
  HELD = 'HELD',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
  COMPLETED = 'COMPLETED',
}
export enum PaymentStatus {
  UNPAID = 'UNPAID',
}

registerEnumType(BookingStatus, { name: 'BookingStatus' });
registerEnumType(PaymentStatus, { name: 'BookingPaymentStatus' });

const guestSchema = new Schema(
  {
    firstName: { type: String, required: true, maxlength: 80 },
    lastName: { type: String, required: true, maxlength: 80 },
    email: { type: String, required: true, maxlength: 254 },
    phone: { type: String, required: true, maxlength: 16 },
    specialRequests: { type: String, maxlength: 500 },
  },
  { _id: false },
);
const priceSchema = new Schema(
  {
    currency: { type: String, required: true, enum: ROOM_CURRENCIES },
    nightlyPrice: { type: Number, required: true, validate: validMinorAmount },
    totalPrice: { type: Number, required: true, validate: validMinorAmount },
    numberOfNights: { type: Number, required: true },
    numberOfRooms: { type: Number, required: true },
    capturedAt: { type: Date, required: true },
  },
  { _id: false },
);
const displaySchema = new Schema(
  {
    name: { type: String, required: true },
    translations: translationSchema(['name']),
  },
  { _id: false },
);

export const BookingSchema = new Schema(
  {
    bookingReference: { type: String, required: true, immutable: true },
    memberId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    hotelId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    cityId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },
    allocatedRoomIds: {
      type: [Schema.Types.ObjectId],
      required: true,
      immutable: true,
    },
    checkIn: { type: String, required: true, immutable: true },
    checkOut: { type: String, required: true, immutable: true },
    hotelTimezone: { type: String, required: true, immutable: true },
    adults: { type: Number, required: true, immutable: true },
    children: { type: Number, required: true, immutable: true },
    guestInformation: { type: guestSchema, required: true, immutable: true },
    priceSnapshot: { type: priceSchema, required: true, immutable: true },
    hotelSnapshot: { type: displaySchema, required: true, immutable: true },
    roomTypeSnapshot: { type: displaySchema, required: true, immutable: true },
    bookingStatus: { type: String, required: true, enum: BookingStatus },
    paymentStatus: {
      type: String,
      required: true,
      enum: PaymentStatus,
      default: PaymentStatus.UNPAID,
    },
    holdExpiresAt: { type: Date, required: true, immutable: true },
    confirmedAt: Date,
    cancelledAt: Date,
    cancellationReason: String,
    expiredAt: Date,
    completedAt: Date,
    idempotencyKey: { type: String, required: true, immutable: true },
    requestFingerprint: { type: String, required: true, immutable: true },
  },
  { timestamps: true },
);

BookingSchema.index({ bookingReference: 1 }, { unique: true });
BookingSchema.index({ memberId: 1, idempotencyKey: 1 }, { unique: true });
BookingSchema.index({ memberId: 1, createdAt: -1, _id: -1 });
BookingSchema.index({ memberId: 1, bookingStatus: 1, holdExpiresAt: 1 });
BookingSchema.index({ bookingStatus: 1, holdExpiresAt: 1 });
BookingSchema.index({ hotelId: 1, checkIn: 1, _id: 1 });
BookingSchema.index({
  hotelId: 1,
  roomTypeId: 1,
  bookingStatus: 1,
  checkOut: 1,
});
BookingSchema.index({ cityId: 1, bookingStatus: 1, checkOut: 1 });
BookingSchema.index({ checkOut: 1, _id: 1 });
BookingSchema.index({ createdAt: -1, _id: -1 });

export type BookingRecord = InferSchemaType<typeof BookingSchema> & {
  _id: Types.ObjectId;
};
