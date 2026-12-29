import {
  DEFAULT_LOCALE,
  Locale,
  negotiateLocale,
  normalizeLocale,
} from './locale.js';
import {
  CATALOG_TEXT,
  HOTEL_MANAGER_TEXT,
  localizedFields,
  localizedSearch,
  translationUpdate,
} from './translated-text.js';

describe('catalog locale negotiation and translation utilities', () => {
  it('normalizes all supported regional tags', () => {
    for (const [tag, locale] of [
      ['en-US', Locale.en],
      ['UZ-uz', Locale.uz],
      ['ko-KR', Locale.ko],
      ['ru-RU', Locale.ru],
      ['ja-JP', Locale.ja],
    ] as const)
      expect(normalizeLocale(tag)).toBe(locale);
    expect(normalizeLocale('xx-YY')).toBeUndefined();
    expect(normalizeLocale('uz_UZ')).toBeUndefined();
  });

  it('honors supported language weights, excludes q=0, and falls back to English', () => {
    expect(negotiateLocale('en-US;q=0.2, ko-KR;q=0.8, ja-JP;q=0.9')).toBe(
      Locale.ja,
    );
    expect(negotiateLocale('ko;q=0, uz;q=1.5, ru;q=0.3')).toBe(Locale.ru);
    expect(negotiateLocale('ja;q=0.8, uz;q=0.8')).toBe(Locale.ja);
    expect(negotiateLocale('de-DE,fr;q=0.9')).toBe(DEFAULT_LOCALE);
    expect(negotiateLocale('')).toBe(DEFAULT_LOCALE);
  });

  it('applies individual fields without modifying the canonical source or exposing the translation tree', () => {
    const record = Object.freeze({
      name: 'Seoul',
      description: 'Original description',
      translations: Object.freeze({ ko: { name: '서울', description: null } }),
    });
    expect(
      localizedFields(record, Locale.ko, {
        name: 'name',
        description: 'description',
      }),
    ).toEqual({ name: '서울', description: 'Original description' });
    expect(record.name).toBe('Seoul');
    expect(record.translations.ko.name).toBe('서울');
  });

  it('writes only permitted locale fields and records explicit clears', () => {
    expect(
      translationUpdate(
        { cityFeatured: true },
        { ko: { name: '  서울  ' }, ja: { description: null } },
        CATALOG_TEXT,
      ),
    ).toEqual({
      $set: {
        cityFeatured: true,
        'translations.ko.name': '서울',
        'translations.ja.description': null,
      },
    });
    expect(() =>
      translationUpdate(
        {},
        JSON.parse('{"ko":{"name":"Protected"}}') as never,
        HOTEL_MANAGER_TEXT,
      ),
    ).toThrow('Translation field is not editable');
    expect(() =>
      translationUpdate(
        {},
        JSON.parse('{"ko.name":{"name":"Unsafe"}}') as never,
        CATALOG_TEXT,
      ),
    ).toThrow('Unsupported translation locale');
  });

  it('matches composed and decomposed Unicode with regex metacharacters treated literally', () => {
    const search = localizedSearch('é.*', Locale.uz, ['cityName']);
    const paths = search.$or ?? [];
    expect(paths).toHaveLength(2);
    expect(paths[0].cityName.test('CAFÉ.*')).toBe(true);
    expect(paths[0].cityName.test('Cafe\u0301.*')).toBe(true);
    expect(paths[1]['translations.uz.name'].test('Caféanything')).toBe(false);
  });
});
