import { isIanaTimezone } from '../../city/city-timezone.js';
import { COUNTRY_CODES, CURRENCY_CODES } from '../../country/country-codes.js';
import { literalSearch, makeSlug, objectId } from './catalog.js';

describe('catalog validation and normalization', () => {
  it('produces stable slugs for accents and non-Latin names', () => {
    expect(makeSlug('  Göreme & nearby  ')).toBe('goreme-nearby');
    expect(makeSlug('서울 특별시')).toBe('서울-특별시');
    expect(() => makeSlug('!!!')).toThrow('Invalid slug');
  });

  it('treats search metacharacters literally', () => {
    expect(literalSearch('.*[x]')?.test('A .*[x] hotel')).toBe(true);
    expect(literalSearch('.*[x]')?.test('Hotel X')).toBe(false);
  });

  it('checks database IDs, country and currency codes, and time zones', () => {
    expect(() => objectId('invalid')).toThrow('Invalid ID');
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(COUNTRY_CODES).toContain('GB');
    expect(COUNTRY_CODES).not.toContain('UK');
    expect(CURRENCY_CODES).toContain('UZS');
    expect(CURRENCY_CODES).not.toContain('ZZZ');
    expect(isIanaTimezone('Asia/Samarkand')).toBe(true);
    expect(isIanaTimezone('Mars/Olympus')).toBe(false);
    expect(isIanaTimezone('+09:00')).toBe(false);
  });
});
