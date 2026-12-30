import { currencyMinorUnits } from '../room-type/room-currencies.js';
import {
  buildOfferCriteria,
  estimatedStayPrice,
  hotelLocalDate,
  isCalendarDate,
  requireLocalCheckIn,
  type OfferInput,
} from './availability.criteria.js';

const now = new Date('2028-02-29T02:00:00.000Z');

function criteria(
  input: Partial<OfferInput> = {},
  requiredDates = false,
  maxStay = 30,
) {
  return buildOfferCriteria(
    { adults: 2, ...input },
    requiredDates,
    maxStay,
    now,
  );
}

describe('availability calendar dates', () => {
  it.each([
    '2028-02-30',
    '2029-02-29',
    '2028-04-31',
    '2028-13-01',
    '2028-02-00',
    '2028-2-29',
    '0000-01-01',
    '2028-02-29T00:00:00Z',
  ])('rejects invalid calendar dates (%s)', (value) => {
    expect(isCalendarDate(value)).toBe(false);
    expect(() => criteria({ checkIn: value, checkOut: '2028-03-02' })).toThrow(
      'valid YYYY-MM-DD',
    );
  });

  it.each([
    ['2028-02-28', '2028-03-01', 2],
    ['2028-03-11', '2028-03-13', 2],
    ['2028-11-04', '2028-11-06', 2],
    ['2028-12-31', '2029-01-02', 2],
  ])(
    'counts calendar nights from %s through %s',
    (checkIn, checkOut, nights) => {
      expect(criteria({ checkIn, checkOut }).stay).toEqual({
        checkIn,
        checkOut,
        nights,
      });
    },
  );

  it('rejects missing partners and stays with no nights or reversed dates', () => {
    expect(criteria().stay).toBeUndefined();
    expect(() => criteria({}, true)).toThrow('Both check-in and check-out');
    expect(() => criteria({ checkIn: '2028-03-01' })).toThrow(
      'Both check-in and check-out',
    );
    expect(() =>
      criteria({ checkIn: '2028-03-01', checkOut: '2028-03-01' }),
    ).toThrow('later than check-in');
    expect(() =>
      criteria({ checkIn: '2028-03-02', checkOut: '2028-03-01' }),
    ).toThrow('later than check-in');
  });

  it('enforces the configured inclusive maximum stay', () => {
    const stay = { checkIn: '2028-03-01', checkOut: '2028-03-31' };
    expect(criteria(stay, true, 30).stay?.nights).toBe(30);
    expect(() => criteria(stay, true, 29)).toThrow('exceed 29 nights');
  });

  it('rejects dates past worldwide and checks borderline dates in the hotel timezone', () => {
    expect(() =>
      criteria({ checkIn: '2028-02-27', checkOut: '2028-03-01' }),
    ).toThrow('in the past');
    const stay = { checkIn: '2028-02-28', checkOut: '2028-03-01', nights: 2 };
    expect(criteria(stay, true).stay).toEqual(stay);
    expect(hotelLocalDate(now, 'America/Los_Angeles')).toBe('2028-02-28');
    expect(hotelLocalDate(now, 'Asia/Tokyo')).toBe('2028-02-29');
    expect(() =>
      requireLocalCheckIn(stay, now, 'America/Los_Angeles'),
    ).not.toThrow();
    expect(() => requireLocalCheckIn(stay, now, 'Asia/Tokyo')).toThrow(
      'hotel timezone',
    );
  });
});

describe('availability guests and prices', () => {
  it('defaults to one room and no children', () => {
    expect(criteria()).toMatchObject({ adults: 2, rooms: 1, children: 0 });
  });

  it('requires one adult per room and bounds the room count and total capacity', () => {
    expect(() => criteria({ adults: 1, rooms: 2 })).toThrow(
      'Each room requires an adult',
    );
    expect(() => criteria({ rooms: 9 })).toThrow(
      'Rooms must be between 1 and 8',
    );
    expect(() => criteria({ adults: 160, children: 1, rooms: 8 })).toThrow(
      'at most 160 guests',
    );
    expect(criteria({ adults: 8, children: 152, rooms: 8 })).toMatchObject({
      adults: 8,
      children: 152,
      rooms: 8,
    });
  });

  it('requires a currency and an ordered safe integer range for nightly price filters', () => {
    expect(() => criteria({ minPrice: 1 })).toThrow(
      'currency filter is required',
    );
    expect(() =>
      criteria({ currency: 'USD', minPrice: 2, maxPrice: 1 }),
    ).toThrow('Invalid nightly room price range');
    expect(() => criteria({ currency: 'USD', minPrice: 1.5 })).toThrow(
      'Invalid nightly room price range',
    );
    expect(() => criteria({ currency: 'XXX' })).toThrow('Unsupported currency');
    expect(
      criteria({ currency: 'USD', minPrice: 15000, maxPrice: 15000 }),
    ).toMatchObject({
      currency: 'USD',
      minPrice: 15000,
      maxPrice: 15000,
    });
  });

  it('uses minor-unit integer arithmetic and rejects unsafe totals', () => {
    expect(estimatedStayPrice(15000, 2, 3)).toBe(90000);
    expect(() => estimatedStayPrice(1.5, 2, 1)).toThrow(
      'positive safe integer',
    );
    expect(estimatedStayPrice(Number.MAX_SAFE_INTEGER, 1, 1)).toBe(
      Number.MAX_SAFE_INTEGER,
    );
    expect(() => estimatedStayPrice(Number.MAX_SAFE_INTEGER, 2, 1)).toThrow(
      'supported integer range',
    );
    expect(currencyMinorUnits('JPY')).toBe(0);
    expect(currencyMinorUnits('USD')).toBe(2);
    expect(currencyMinorUnits('KWD')).toBe(3);
  });
});
