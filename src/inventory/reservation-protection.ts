import { ConflictException } from '@nestjs/common';
import type { ClientSession, QueryFilter } from 'mongoose';
import {
  BookingSchema,
  BookingStatus,
  type BookingRecord,
} from '../booking/booking.schema.js';
import type { DatabaseService } from '../database/database.service.js';

export async function protectReservedInventory(
  database: DatabaseService,
  scope: QueryFilter<BookingRecord>,
  session?: ClientSession,
) {
  const bookings = await database.getModel('Booking', BookingSchema);
  const now = new Date();
  // UTC-12 is the last calendar to roll over. A conservative lower bound
  // includes all stays still active in their booked timezone.
  const earliestToday = new Date(now.getTime() - 43_200_000)
    .toISOString()
    .slice(0, 10);
  const reserved = bookings.exists({
    ...scope,
    checkOut: { $gt: earliestToday },
    $or: [
      { bookingStatus: BookingStatus.CONFIRMED },
      { bookingStatus: BookingStatus.HELD, holdExpiresAt: { $gt: now } },
    ],
  });
  if (session) reserved.session(session);
  if (await reserved)
    throw new ConflictException('This change affects an active reservation');
}
