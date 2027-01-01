import { ROOM_NUMBER, normalizeRoomNumber } from '../../room/room-number.js';
import { currencyMinorUnits } from '../../room-type/room-currencies.js';
import { demoCapacity, demoRoomNumber, loadRoomManifest } from './manifest.js';

describe('researched demo room catalog', () => {
  it('keeps real room facts separate from demo prices and synthetic room numbers', () => {
    const catalog = loadRoomManifest();
    expect(catalog).toHaveLength(21);
    expect(new Set(catalog.map(({ hotel }) => hotel)).size).toBe(10);
    expect(new Set(catalog.map(({ currency }) => currency))).toEqual(
      new Set(['JPY', 'GBP', 'USD', 'EUR']),
    );
    expect(currencyMinorUnits('JPY')).toBe(0);
    const numbers = catalog.flatMap(({ hotel, slug }) =>
      [1, 2, 3].map((slot) => demoRoomNumber(hotel, slug, slot)),
    );
    expect(new Set(numbers).size).toBe(63);
    expect(
      numbers.every(
        (number) =>
          number.startsWith('DEMO-') &&
          ROOM_NUMBER.test(normalizeRoomNumber(number)),
      ),
    ).toBe(true);
    expect(
      catalog.every(
        ({ sources, photos, descriptions }) =>
          sources.length > 0 &&
          photos.length === 0 &&
          Object.keys(descriptions).length === 5,
      ),
    ).toBe(true);
  });

  it('defaults uncertain occupancy to one adult and applies a verified parent-child limit', () => {
    expect(demoCapacity({ total: 4 })).toEqual({
      roomMaxAdults: 1,
      roomMaxChildren: 0,
      roomMaxGuests: 1,
    });
    expect(demoCapacity({ adults: 2, children: 1, total: 3 })).toEqual({
      roomMaxAdults: 2,
      roomMaxChildren: 1,
      roomMaxGuests: 3,
    });
    const source = loadRoomManifest()[0];
    expect(() => loadRoomManifest([{ ...source, demoPrice: 1.5 }])).toThrow();
    expect(() =>
      loadRoomManifest([{ ...source, occupancy: { adults: 4, total: 2 } }]),
    ).toThrow();
  });

  it('requires reusable room photo evidence, correct ownership, and unique files', () => {
    const [first, second] = loadRoomManifest();
    const photo = {
      url: `/uploads/rooms/${first.hotel}/${first.slug}/cover.webp`,
      source: 'https://example.test/license-evidence',
      original: 'https://example.test/room-photo.webp',
      author: 'Test photographer',
      license: 'https://creativecommons.org/licenses/by/4.0/',
      attribution: 'Test photographer, CC BY 4.0',
      verifiedOn: first.verifiedOn,
      alt: 'Room test fixture',
      isCover: true,
      width: 1600,
      height: 1000,
      bytes: 1024,
      sha256: 'a'.repeat(64),
      contentType: 'image/webp',
    };
    expect(loadRoomManifest([{ ...first, photos: [photo] }])).toHaveLength(1);
    expect(() => loadRoomManifest([{ ...second, photos: [photo] }])).toThrow();
    expect(() =>
      loadRoomManifest([
        { ...first, photos: [photo] },
        {
          ...second,
          photos: [
            {
              ...photo,
              url: `/uploads/rooms/${second.hotel}/${second.slug}/cover.webp`,
            },
          ],
        },
      ]),
    ).toThrow();
    expect(() =>
      loadRoomManifest([
        {
          ...first,
          photos: [{ ...photo, license: 'https://example.test/terms' }],
        },
      ]),
    ).toThrow();
    expect(() =>
      loadRoomManifest([{ ...first, photos: [{ ...photo, width: 900 }] }]),
    ).toThrow();
  });
});
