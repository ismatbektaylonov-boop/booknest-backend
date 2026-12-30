import { BadRequestException, HttpException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import {
  hotelLocalDate,
  type StayRange,
} from '../availability/availability.criteria.js';
import { objectId } from '../common/catalog/catalog.js';
import type {
  BookingLookupInput,
  CreateBookingHoldInput,
} from './booking.dto.js';
import { BookingStatus, type BookingRecord } from './booking.schema.js';

export class BookingException extends HttpException {
  constructor(code: string, message: string, status = 409) {
    super({ bookingCode: code, message }, status);
  }
}

export function bookingReference() {
  return 'BN-' + randomBytes(10).toString('hex').toUpperCase();
}

export function stayDates(stay: StayRange) {
  const date = new Date(stay.checkIn + 'T00:00:00.000Z');
  return Array.from({ length: stay.nights }, () => {
    const night = date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 1);
    return night;
  });
}

export function bookingLookup(input: BookingLookupInput) {
  if (Boolean(input.id) === Boolean(input.bookingReference))
    throw new BadRequestException('Provide either a booking ID or reference');
  return input.id
    ? { _id: objectId(input.id) }
    : { bookingReference: input.bookingReference };
}

export function bookingFingerprint(input: CreateBookingHoldInput) {
  const guest = input.guestInformation;
  const normalizedGuest = {
    firstName: guest.firstName.normalize('NFC'),
    lastName: guest.lastName.normalize('NFC'),
    email: guest.email,
    phone: guest.phone,
    specialRequests: guest.specialRequests?.normalize('NFC'),
  };
  const fields = [
    objectId(input.hotelId).toHexString(),
    objectId(input.roomTypeId).toHexString(),
    input.checkIn,
    input.checkOut,
    input.adults,
    input.children,
    input.rooms,
    input.expectedCurrency,
    input.expectedNightlyPrice,
    normalizedGuest,
  ];
  return {
    guest: normalizedGuest,
    fingerprint: createHash('sha256')
      .update(JSON.stringify(fields))
      .digest('hex'),
  };
}

export function effectiveBookingStatus(
  booking: Pick<BookingRecord, 'bookingStatus' | 'holdExpiresAt'>,
  now: Date,
) {
  return booking.bookingStatus === BookingStatus.HELD &&
    booking.holdExpiresAt <= now
    ? BookingStatus.EXPIRED
    : booking.bookingStatus;
}

export enum BookingAction {
  CONFIRM = 'CONFIRM',
  CANCEL = 'CANCEL',
  COMPLETE = 'COMPLETE',
}

export function bookingTransition(
  booking: Pick<
    BookingRecord,
    'bookingStatus' | 'holdExpiresAt' | 'hotelTimezone' | 'checkIn' | 'checkOut'
  >,
  action: BookingAction,
  now: Date,
): BookingStatus {
  const status = effectiveBookingStatus(booking, now);
  if (status === BookingStatus.EXPIRED) return status;
  const today = hotelLocalDate(now, booking.hotelTimezone);

  if (action === BookingAction.CONFIRM) {
    if (status === BookingStatus.CONFIRMED) return status;
    if (status === BookingStatus.HELD && booking.checkIn >= today)
      return BookingStatus.CONFIRMED;
  }
  if (action === BookingAction.CANCEL) {
    if (status === BookingStatus.CANCELLED) return status;
    if (
      status === BookingStatus.HELD ||
      (status === BookingStatus.CONFIRMED && today < booking.checkIn)
    )
      return BookingStatus.CANCELLED;
  }
  if (action === BookingAction.COMPLETE) {
    if (status === BookingStatus.COMPLETED) return status;
    if (status === BookingStatus.CONFIRMED && today >= booking.checkOut)
      return BookingStatus.COMPLETED;
  }
  throw new BookingException(
    'BOOKING_INVALID_TRANSITION',
    'The booking is not eligible for this operation',
  );
}
