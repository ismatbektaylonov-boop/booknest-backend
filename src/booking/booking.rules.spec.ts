import {
  BookingAction,
  bookingLookup,
  bookingReference,
  bookingTransition,
  stayDates,
} from './booking.rules.js';
import { BookingStatus } from './booking.schema.js';

describe('booking rules', () => {
  const booking = {
    bookingStatus: BookingStatus.HELD,
    holdExpiresAt: new Date('2030-03-31T00:30:00Z'),
    checkIn: '2030-03-31',
    checkOut: '2030-04-02',
    hotelTimezone: 'Asia/Tokyo',
  };
  it('counts half-open calendar nights at leap and year boundaries', () => {
    expect(
      stayDates({ checkIn: '2032-02-28', checkOut: '2032-03-02', nights: 3 }),
    ).toEqual(['2032-02-28', '2032-02-29', '2032-03-01']);
    expect(
      stayDates({ checkIn: '2030-12-31', checkOut: '2031-01-02', nights: 2 }),
    ).toEqual(['2030-12-31', '2031-01-01']);
  });
  it('cannot confirm at the expiration instant', () => {
    expect(
      bookingTransition(
        booking,
        BookingAction.CONFIRM,
        new Date('2030-03-31T00:29:59Z'),
      ),
    ).toBe(BookingStatus.CONFIRMED);
    expect(
      bookingTransition(booking, BookingAction.CONFIRM, booking.holdExpiresAt),
    ).toBe(BookingStatus.EXPIRED);
  });
  it('enforces cancellation and completion using the hotel calendar', () => {
    const confirmed = { ...booking, bookingStatus: BookingStatus.CONFIRMED };
    expect(
      bookingTransition(
        confirmed,
        BookingAction.CANCEL,
        new Date('2030-03-30T14:59:59Z'),
      ),
    ).toBe(BookingStatus.CANCELLED);
    expect(() =>
      bookingTransition(
        confirmed,
        BookingAction.CANCEL,
        new Date('2030-03-30T15:00:00Z'),
      ),
    ).toThrow();
    expect(() =>
      bookingTransition(
        confirmed,
        BookingAction.COMPLETE,
        new Date('2030-04-01T14:59:59Z'),
      ),
    ).toThrow();
    expect(
      bookingTransition(
        confirmed,
        BookingAction.COMPLETE,
        new Date('2030-04-01T15:00:00Z'),
      ),
    ).toBe(BookingStatus.COMPLETED);
  });
  it('retains terminal results only when retrying the same action', () => {
    const cancelled = { ...booking, bookingStatus: BookingStatus.CANCELLED };
    expect(
      bookingTransition(cancelled, BookingAction.CANCEL, booking.holdExpiresAt),
    ).toBe(BookingStatus.CANCELLED);
    expect(() =>
      bookingTransition(
        cancelled,
        BookingAction.CONFIRM,
        booking.holdExpiresAt,
      ),
    ).toThrow();
  });
  it('generates reference format and requires exactly one lookup identifier', () => {
    const reference = bookingReference();
    expect(reference).toMatch(/^BN-[A-F0-9]{20}$/);
    expect(bookingLookup({ bookingReference: reference })).toEqual({
      bookingReference: reference,
    });
    expect(() => bookingLookup({})).toThrow();
    expect(() =>
      bookingLookup({
        id: '0123456789abcdef01234567',
        bookingReference: reference,
      }),
    ).toThrow();
  });
});
