import { DEFAULT_LOCALE, type Locale } from '../i18n/locale.js';
import {
  CATALOG_TEXT,
  localizedFields,
  localizedSearch,
  translationsForInsert,
  translationUpdate,
} from '../i18n/translated-text.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Types } from 'mongoose';

import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  catalogSort,
  findCatalogPage,
  makeSlug,
  objectId,
  rejectDuplicate,
  validatedSlug,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import type {
  AdminCountryListInput,
  CountryListInput,
  CreateCountryInput,
  UpdateCountryInput,
} from './country.dto.js';
import { CountrySchema } from './country.schema.js';

const updateFields = [
  'countryName',
  'countryDescription',
  'countryImage',
  'countryStatus',
  'countryCurrency',
  'countryFeatured',
] as const;

function toCountry<T extends { _id: { toHexString(): string } }>(record: T) {
  return { ...record, _id: record._id.toHexString() };
}

@Injectable()
export class CountryService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Country', CountrySchema);
  }

  async create(input: CreateCountryInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, updateFields),
        translations: translationsForInsert(input.translations, CATALOG_TEXT),
        countryCode: input.countryCode,
        countrySlug: makeSlug(input.countryName),
      }),
      'Country code or slug already exists',
    );
    return toCountry(record.toObject());
  }

  async update(id: string, input: UpdateCountryInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model
        .findOneAndUpdate(
          { _id: objectId(id), countryStatus: { $ne: CatalogStatus.ARCHIVED } },
          translationUpdate(
            allowedUpdate(input, updateFields),
            input.translations,
            CATALOG_TEXT,
          ),
          { returnDocument: 'after', runValidators: true },
        )
        .lean(),
      'Country code or slug already exists',
    );
    if (!record) throw new NotFoundException('Editable country not found');
    return toCountry(record);
  }

  async archive(id: string) {
    const model = await this.model();
    const record = await model
      .findByIdAndUpdate(
        objectId(id),
        { $set: { countryStatus: CatalogStatus.ARCHIVED } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Country not found');
    return toCountry(record);
  }

  async restore(id: string) {
    const model = await this.model();
    const record = await model
      .findOneAndUpdate(
        { _id: objectId(id), countryStatus: CatalogStatus.ARCHIVED },
        { $set: { countryStatus: CatalogStatus.ACTIVE } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Archived country not found');
    return toCountry(record);
  }

  publicList(
    input: CountryListInput,
    locale: Locale,
    featured = input.featured,
  ) {
    return this.list(input, CatalogStatus.ACTIVE, featured, locale);
  }

  adminList(input: AdminCountryListInput) {
    return this.list(input, input.status);
  }

  private async list(
    input: CountryListInput,
    status?: CatalogStatus,
    featured = input.featured,
    locale?: Locale,
  ) {
    const model = await this.model();
    const result = await findCatalogPage(
      model,
      this.filters(input, status, featured, locale),
      input,
      catalogSort('countryName', input.sort),
    );
    return {
      ...result,
      items: result.items.map((row) => {
        const record = toCountry(row);
        return locale
          ? localizedFields(record, locale, {
              name: 'countryName',
              description: 'countryDescription',
            })
          : record;
      }),
    };
  }

  private filters(
    input: CountryListInput,
    status?: CatalogStatus,
    featured = input.featured,
    locale?: Locale,
  ) {
    return {
      ...(status && { countryStatus: status }),
      ...(featured !== undefined && { countryFeatured: featured }),

      ...localizedSearch(input.search, locale, [
        'countryName',
        'countrySlug',
        'countryCode',
      ]),
    };
  }

  async bySlug(slug: string, locale = DEFAULT_LOCALE) {
    const model = await this.model();
    const country = await model
      .findOne({
        countrySlug: validatedSlug(slug),
        countryStatus: CatalogStatus.ACTIVE,
      })
      .lean();
    if (!country) throw new NotFoundException('Country not found');
    return localizedFields(toCountry(country), locale, {
      name: 'countryName',
      description: 'countryDescription',
    });
  }

  async requireExisting(id: Types.ObjectId) {
    const model = await this.model();
    if (!(await model.exists({ _id: id })))
      throw new BadRequestException('Country does not exist');
  }
}
