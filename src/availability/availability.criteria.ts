import { BadRequestException } from '@nestjs/common';
import { ROOM_CURRENCIES } from '../room-type/room-currencies.js';
import {
  MAX_GUESTS,
  validMinorAmount,
} from '../room-type/room-type.validation.js';

const DAY_MS = 86_400_000;
export const MAX_ROOMS = 8;
export const MAX_GROUP_SIZE = MAX_ROOMS * MAX_GUESTS;
export const MAX_GROUP_CHILDREN = MAX_ROOMS * (MAX_GUESTS - 1);
export const DATE_ONLY = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export interface OfferInput {
  adults: number;
  children?: number;
  rooms?: number;
  checkIn?: string;
  checkOut?: string;
  currency?: string;
  minPrice?: number;
  maxPrice?: number;
  roomAmenityIds?: string[];
}

export interface StayRange {
  checkIn: string;
  checkOut: string;
  nights: number;
}

export interface OfferCriteria {
  adults: number;
  children: number;
  rooms: number;
  stay?: StayRange;
  currency?: string;
  minPrice?: number;
  maxPrice?: number;
  roomAmenityIds?: string[];
  now: Date;
}

export function isCalendarDate(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
  );
}

export function hotelLocalDate(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value;
  return `${part('year')?.padStart(4, '0')}-${part('month')}-${part('day')}`;
}

export function requireLocalCheckIn(
  stay: StayRange,
  now: Date,
  timezone: string,
): void {
  if (stay.checkIn < hotelLocalDate(now, timezone)) {
    throw new BadRequestException(
      'Check-in cannot be in the past in the hotel timezone',
    );
  }
}

function stayRange(
  checkIn: string | undefined,
  checkOut: string | undefined,
  required: boolean,
  maxStay: number,
  now: Date,
): StayRange | undefined {
  if (checkIn === undefined && checkOut === undefined && !required) return;
  if (checkIn === undefined || checkOut === undefined) {
    throw new BadRequestException('Both check-in and check-out are required');
  }
  if (!isCalendarDate(checkIn) || !isCalendarDate(checkOut)) {
    throw new BadRequestException(
      'Check-in and check-out must be valid YYYY-MM-DD dates',
    );
  }

  const nights = (Date.parse(checkOut) - Date.parse(checkIn)) / DAY_MS;
  if (nights < 1) {
    throw new BadRequestException('Check-out must be later than check-in');
  }
  if (nights > maxStay) {
    throw new BadRequestException(`Stay cannot exceed ${maxStay} nights`);
  }
  // UTC−12 is the last local calendar to roll over, so only earlier dates are past worldwide.
  const earliestToday = new Date(now.getTime() - DAY_MS / 2)
    .toISOString()
    .slice(0, 10);
  if (checkIn < earliestToday)
    throw new BadRequestException('Check-in cannot be in the past');
  return { checkIn, checkOut, nights };
}

export function buildOfferCriteria(
  input: OfferInput,
  requiredDates: boolean,
  maxStay: number,
  now: Date,
): OfferCriteria {
  const {
    adults,
    children = 0,
    rooms = 1,
    currency,
    minPrice,
    maxPrice,
    roomAmenityIds,
  } = input;
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > MAX_ROOMS) {
    throw new BadRequestException(`Rooms must be between 1 and ${MAX_ROOMS}`);
  }
  if (
    !Number.isInteger(adults) ||
    adults < rooms ||
    adults > MAX_GROUP_SIZE ||
    !Number.isInteger(children) ||
    children < 0 ||
    children > MAX_GROUP_CHILDREN ||
    adults + children > MAX_GROUP_SIZE
  ) {
    throw new BadRequestException(
      `Each room requires an adult and a group may contain at most ${MAX_GROUP_SIZE} guests`,
    );
  }
  if (currency !== undefined && !ROOM_CURRENCIES.includes(currency)) {
    throw new BadRequestException('Unsupported currency');
  }
  if ((minPrice !== undefined || maxPrice !== undefined) && !currency) {
    throw new BadRequestException(
      'A currency filter is required when filtering by price',
    );
  }
  if (
    (minPrice !== undefined && !validMinorAmount(minPrice)) ||
    (maxPrice !== undefined && !validMinorAmount(maxPrice)) ||
    (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)
  ) {
    throw new BadRequestException('Invalid nightly room price range');
  }
  const stay = stayRange(
    input.checkIn,
    input.checkOut,
    requiredDates,
    maxStay,
    now,
  );
  return {
    adults,
    children,
    rooms,
    stay,
    currency,
    minPrice,
    maxPrice,
    roomAmenityIds,
    now,
  };
}

export function estimatedStayPrice(
  nightlyPrice: number,
  rooms: number,
  nights: number,
): number {
  if (!validMinorAmount(nightlyPrice)) {
    throw new BadRequestException(
      'Nightly room price must be a positive safe integer in minor units',
    );
  }
  const total = nightlyPrice * rooms * nights;
  if (!validMinorAmount(total)) {
    throw new BadRequestException(
      'Estimated stay price exceeds the supported integer range',
    );
  }
  return total;
}
