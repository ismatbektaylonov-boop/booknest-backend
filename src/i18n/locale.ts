import { registerEnumType } from '@nestjs/graphql';

export enum Locale {
  en = 'en',
  uz = 'uz',
  ko = 'ko',
  ru = 'ru',
  ja = 'ja',
}

registerEnumType(Locale, { name: 'Locale' });

export const SUPPORTED_LOCALES = Object.values(Locale);
export const DEFAULT_LOCALE = Locale.en;

export function normalizeLocale(tag: string): Locale | undefined {
  if (!tag || tag.length > 64) return undefined;
  try {
    const language = new Intl.Locale(tag).language;
    return SUPPORTED_LOCALES.find((locale) => locale === language);
  } catch {
    return undefined;
  }
}

export function negotiateLocale(header: string): Locale {
  let selected = DEFAULT_LOCALE;
  let highest = 0;
  for (const entry of header.split(',')) {
    const [tag, weight, ...extra] = entry.trim().split(';');
    if (extra.length) continue;
    const locale = normalizeLocale(tag.trim());
    if (!locale) continue;
    const match = weight?.trim().match(/^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/i);
    const quality = weight === undefined ? 1 : Number(match?.[1] ?? 0);
    if (quality > highest) {
      highest = quality;
      selected = locale;
    }
  }
  return selected;
}
