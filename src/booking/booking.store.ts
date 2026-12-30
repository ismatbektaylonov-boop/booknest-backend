import { Injectable } from '@nestjs/common';
import type { ClientSession, Model, Types } from 'mongoose';
import { RoomNightOccupancySchema } from '../availability/room-night-occupancy.schema.js';
import { DatabaseService } from '../database/database.service.js';
import { BookingSchema, BookingStatus } from './booking.schema.js';

@Injectable()
export class BookingStore {
  constructor(private readonly database: DatabaseService) {}

  bookings() {
    return this.database.getModel('Booking', BookingSchema);
  }

  occupancy() {
    return this.database.getModel(
      'RoomNightOccupancy',
      RoomNightOccupancySchema,
    );
  }

  async reclaim(
    ids: Types.ObjectId[],
    now: Date,
    session: ClientSession,
    bookings: Model<BookingDocument>,
  ) {
    if (!ids.length) return;
    const expired = await bookings
      .find({
        _id: { $in: ids },
        bookingStatus: BookingStatus.HELD,
        holdExpiresAt: { $lte: now },
      })
      .select('_id')
      .session(session)
      .lean();
    const expiredIds = expired.map(({ _id }) => _id);
    if (!expiredIds.length) return;
    // Both commands share the snapshot. A competing lifecycle update aborts
    // this transaction before its occupancy deletion can commit.
    await bookings.updateMany(
      { _id: { $in: expiredIds } },
      { $set: { bookingStatus: BookingStatus.EXPIRED, expiredAt: now } },
      { session },
    );
    const occupancy = await this.occupancy();
    await occupancy.deleteMany({ bookingId: { $in: expiredIds } }, { session });
  }

  async expire(
    _id: Types.ObjectId,
    now: Date,
    session: ClientSession,
    bookings: Model<BookingDocument>,
  ) {
    const expired = await bookings
      .findOneAndUpdate(
        {
          _id,
          bookingStatus: BookingStatus.HELD,
          holdExpiresAt: { $lte: now },
        },
        { $set: { bookingStatus: BookingStatus.EXPIRED, expiredAt: now } },
        { session, returnDocument: 'after' },
      )
      .lean();
    if (expired) {
      const occupancy = await this.occupancy();
      await occupancy.deleteMany({ bookingId: _id }, { session });
    }
    return expired;
  }
}

type BookingDocument = import('mongoose').InferSchemaType<typeof BookingSchema>;
