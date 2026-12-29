import { Kind } from 'graphql';
import { normalizeRoomNumber } from '../room/room-number.js';
import { MinorUnitAmountScalar } from './minor-unit-amount.scalar.js';
import { currencyMinorUnits } from './room-currencies.js';
import { RoomTypeSort } from './room-type.enums.js';
import { roomTypeSort } from './room-type.queries.js';
import { validCapacity } from './room-type.validation.js';

describe('room inventory rules', () => {
  it('allows different room configurations while requiring an adult and consistent limits', () => {
    expect(
      validCapacity({ roomMaxAdults: 2, roomMaxChildren: 2, roomMaxGuests: 3 }),
    ).toBe(true);
    expect(
      validCapacity({ roomMaxAdults: 0, roomMaxChildren: 2, roomMaxGuests: 2 }),
    ).toBe(false);
    expect(
      validCapacity({ roomMaxAdults: 2, roomMaxChildren: 2, roomMaxGuests: 2 }),
    ).toBe(false);
    expect(
      validCapacity({ roomMaxAdults: 2, roomMaxChildren: 1, roomMaxGuests: 4 }),
    ).toBe(false);
  });

  it('keeps monetary integers exact and rejects malformed or unsafe amounts', () => {
    const scalar = new MinorUnitAmountScalar();
    expect(scalar.parseValue(Number.MAX_SAFE_INTEGER)).toBe(
      Number.MAX_SAFE_INTEGER,
    );
    for (const value of [
      0,
      -1,
      1.1,
      '1',
      Number.MAX_SAFE_INTEGER + 1,
      Infinity,
      NaN,
    ]) {
      expect(() => scalar.parseValue(value)).toThrow('positive safe integer');
    }
    expect(() =>
      scalar.parseLiteral({ kind: Kind.FLOAT, value: '1.0' }),
    ).toThrow('positive safe integer');
  });

  it('uses published minor units and requires the same currency for price sorting', () => {
    expect(currencyMinorUnits('JPY')).toBe(0);
    expect(currencyMinorUnits('USD')).toBe(2);
    expect(currencyMinorUnits('KWD')).toBe(3);
    expect(currencyMinorUnits('CLF')).toBe(4);
    expect(currencyMinorUnits('XAU')).toBeUndefined();
    expect(() => roomTypeSort({ sort: RoomTypeSort.PRICE_DESC })).toThrow(
      'currency filter',
    );
    expect(
      roomTypeSort({ sort: RoomTypeSort.PRICE_ASC, currency: 'JPY' }),
    ).toEqual({ roomBasePrice: 1, _id: 1 });
  });

  it('normalizes width, whitespace and case for physical room identifiers', () => {
    expect(normalizeRoomNumber(' １０１   a ')).toBe('101 A');
    expect(normalizeRoomNumber(' 101 a ')).toBe('101 A');
  });
});
