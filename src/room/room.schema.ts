import { Schema, type InferSchemaType, type Types } from 'mongoose';
import { RoomStatus } from './room.enums.js';
import { normalizeRoomNumber, ROOM_NUMBER } from './room-number.js';

export const RoomSchema = new Schema(
  {
    hotelId: {
      type: Schema.Types.ObjectId,
      ref: 'Hotel',
      required: true,
      immutable: true,
    },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: 'RoomType',
      required: true,
    },
    isDemo: { type: Boolean, immutable: true },
    demoSeedKey: { type: String, immutable: true },
    roomNumber: {
      type: String,
      required: true,
      set: normalizeRoomNumber,
      match: ROOM_NUMBER,
    },
    roomFloor: { type: String, trim: true, maxlength: 16 },
    roomStatus: {
      type: String,
      enum: RoomStatus,
      default: RoomStatus.ACTIVE,
      required: true,
    },
  },
  { timestamps: true, collection: 'rooms' },
);

RoomSchema.index({ hotelId: 1, roomNumber: 1 }, { unique: true });
RoomSchema.index(
  { hotelId: 1, demoSeedKey: 1 },
  {
    unique: true,
    partialFilterExpression: { demoSeedKey: { $type: 'string' } },
  },
);
RoomSchema.index({ hotelId: 1, roomStatus: 1, roomNumber: 1, _id: 1 });
RoomSchema.index({ roomTypeId: 1, roomStatus: 1 });

export type RoomRecord = InferSchemaType<typeof RoomSchema> & {
  _id: Types.ObjectId;
};
