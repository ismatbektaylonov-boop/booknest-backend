import { BadRequestException } from '@nestjs/common';
import { Schema } from 'mongoose';
import { literalSearch } from '../common/catalog/catalog.js';
import { SUPPORTED_LOCALES, type Locale } from './locale.js';

export const CATALOG_TEXT = ['name', 'description'] as const;
export const HOTEL_POLICY_TEXT = [
  'cancellationPolicy',
  'childPolicy',
  'petPolicy',
  'smokingPolicy',
  'additionalInformation',
] as const;
export const HOTEL_MANAGER_TEXT = [
  'description',
  ...HOTEL_POLICY_TEXT,
] as const;
export const HOTEL_TEXT = ['name', ...HOTEL_MANAGER_TEXT] as const;

const maxLengths = {
  name: 120,
  description: 4000,
  shortDescription: 350,
  tagline: 180,
  story: 4000,
  philosophy: 1000,
  disclosure: 500,
  architecture: 1000,
  interior: 1000,
  cancellationPolicy: 2000,
  childPolicy: 2000,
  petPolicy: 2000,
  smokingPolicy: 2000,
  additionalInformation: 2000,
} as const;

type TextField = keyof typeof maxLengths;
export type Translations<K extends TextField = TextField> = Partial<
  Record<Locale, Partial<Record<K, string | null>>>
>;

export function translationSchema<K extends TextField>(fields: readonly K[]) {
  const textSchema = new Schema<Partial<Record<K, string>>>(
    Object.fromEntries(
      fields.map((field) => [
        field,
        {
          type: String,
          trim: true,
          validate: (value: string | null) =>
            value === null || Array.from(value).length <= maxLengths[field],
        },
      ]),
    ),
    { _id: false, strict: 'throw' },
  );
  return new Schema<Translations<K>>(
    Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, textSchema])),
    { _id: false, strict: 'throw' },
  );
}

function translationEntries<K extends TextField>(
  input: Translations<K> | undefined,
  fields: readonly K[],
) {
  const entries: Array<[Locale, K, string | null]> = [];
  if (input === undefined) return entries;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('Expected a translation object');
  }
  for (const [key, values] of Object.entries(input)) {
    const locale = SUPPORTED_LOCALES.find((item) => item === key);
    if (!locale)
      throw new BadRequestException('Unsupported translation locale');
    if (values === undefined) continue;
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      throw new BadRequestException('Unsupported translation locale or value');
    }
    for (const [key, value] of Object.entries(values)) {
      const field = fields.find((item) => item === key);
      if (!field)
        throw new BadRequestException('Translation field is not editable');
      if (value === undefined) continue;
      if (value === null) {
        entries.push([locale, field, null]);
      } else if (typeof value === 'string') {
        const text = value.trim().normalize('NFC');
        if (!text || Array.from(text).length > maxLengths[field]) {
          throw new BadRequestException('Invalid translated text length');
        }
        entries.push([locale, field, text]);
      } else {
        throw new BadRequestException('Invalid translated text value');
      }
    }
  }
  return entries;
}

export function translationsForInsert<K extends TextField>(
  input: Translations<K> | undefined,
  fields: readonly K[],
) {
  const result: Translations<K> = {};
  for (const [locale, field, value] of translationEntries(input, fields)) {
    const entry: Partial<Record<K, string | null>> = result[locale] ?? {};
    entry[field] = value;
    result[locale] = entry;
  }
  return Object.keys(result).length ? result : undefined;
}

export function translationUpdate<K extends TextField>(
  values: Record<string, unknown>,
  input: Translations<K> | undefined,
  fields: readonly K[],
) {
  const $set = { ...values };
  for (const [locale, field, value] of translationEntries(input, fields)) {
    $set[`translations.${locale}.${field}`] = value;
  }
  return { $set };
}

export function localizedFields<
  T extends { translations?: Translations | null },
>(
  record: T,
  locale: Locale,
  mapping: Partial<Record<TextField, keyof Omit<T, 'translations'>>>,
) {
  const { translations, ...copy } = record;
  const translated = translations?.[locale];
  if (!translated) return copy;
  for (const field of Object.keys(mapping) as TextField[]) {
    const key = mapping[field];
    const value = translated[field];
    if (key !== undefined && value) Object.assign(copy, { [key]: value });
  }
  return copy;
}

export function localizedSearch(
  search: string | undefined,
  locale: Locale | undefined,
  canonical: readonly string[],
  documentPaths: readonly string[] = [''],
  translatedFields: readonly TextField[] = ['name'],
) {
  if (!search) return {};
  const forms = [
    ...new Set([search.normalize('NFC'), search.normalize('NFD')]),
  ];
  const escaped = forms.map((form) => literalSearch(form)!.source);
  const pattern = new RegExp(escaped.join('|'), 'i');
  const translatedPaths = locale
    ? documentPaths.flatMap((document) => {
        const prefix = document ? `${document}.` : '';
        return translatedFields.map(
          (field) => `${prefix}translations.${locale}.${field}`,
        );
      })
    : [];
  const paths = [...canonical, ...translatedPaths];
  return { $or: paths.map((path) => ({ [path]: pattern })) };
}
