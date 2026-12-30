import { Schema } from 'mongoose';
import { isCalendarDate } from './availability.criteria.js';

export const ROOM_NIGHT_OCCUPANCY_COLLECTION = 'roomnightoccupancies';

export const RoomNightOccupancySchema = new Schema(
  {
    roomId: {
      type: Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
      immutable: true,
    },
    stayDate: {
      type: String,
      required: true,
      immutable: true,
      validate: isCalendarDate,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      immutable: true,
    },
    holdExpiresAt: Date,
  },
  { collection: ROOM_NIGHT_OCCUPANCY_COLLECTION },
);

RoomNightOccupancySchema.index({ roomId: 1, stayDate: 1 }, { unique: true });
RoomNightOccupancySchema.index({ bookingId: 1 }, { sparse: true });
