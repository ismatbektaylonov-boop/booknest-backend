import { HotelSort } from './hotel.enums.js';
import { hotelSort } from './hotel.queries.js';
import {
  LOCAL_TIME,
  validCoordinates,
  validGallery,
} from './hotel.validation.js';

describe('hotel catalog rules', () => {
  it('validates longitude-latitude order and rejects non-finite coordinates', () => {
    expect(validCoordinates([127, 37])).toBe(true);
    expect(validCoordinates([-180, 90])).toBe(true);
    expect(validCoordinates([37, 127])).toBe(false);
    expect(validCoordinates([0, Number.NaN])).toBe(false);
    expect(validCoordinates([0, 0, 100])).toBe(false);
  });

  it('requires an exact 24-hour local time', () => {
    for (const value of ['00:00', '14:30', '23:59'])
      expect(LOCAL_TIME.test(value)).toBe(true);
    for (const value of ['24:00', '9:00', '11:60', '15:00Z'])
      expect(LOCAL_TIME.test(value)).toBe(false);
  });

  it('rejects a duplicate image URL, multiple covers, and galleries above the limit', () => {
    const first = { url: 'https://images.example.test/first', isCover: true };
    const second = {
      url: 'https://images.example.test/second',
      isCover: false,
    };
    expect(validGallery([first, second])).toBe(true);
    expect(validGallery([first, { ...first, isCover: false }])).toBe(false);
    expect(validGallery([first, { ...second, isCover: true }])).toBe(false);
    expect(
      validGallery(
        Array.from({ length: 21 }, (_, i) => ({
          url: `https://images.example.test/${i}`,
          isCover: false,
        })),
      ),
    ).toBe(false);
  });

  it('uses a stable secondary key for paginated star sorting', () => {
    expect(hotelSort(HotelSort.STARS_DESC)).toEqual({
      hotelStars: -1,
      _id: -1,
    });
  });
});
