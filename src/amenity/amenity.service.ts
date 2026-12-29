import { type Locale } from '../i18n/locale.js';
import {
  CATALOG_TEXT,
  localizedFields,
  localizedSearch,
  translationsForInsert,
  translationUpdate,
} from '../i18n/translated-text.js';
import { Injectable, NotFoundException } from '@nestjs/common';

import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  catalogSort,
  findCatalogPage,
  makeSlug,
  objectId,
  rejectDuplicate,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import type {
  AdminAmenityListInput,
  AmenityListInput,
  CreateAmenityInput,
  UpdateAmenityInput,
} from './amenity.dto.js';
import { AmenitySchema } from './amenity.schema.js';

const updateFields = [
  'amenityName',
  'amenityDescription',
  'amenityIcon',
  'amenityStatus',
  'amenityOrder',
] as const;

function toAmenity<T extends { _id: { toHexString(): string } }>(record: T) {
  return { ...record, _id: record._id.toHexString() };
}

@Injectable()
export class AmenityService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Amenity', AmenitySchema);
  }

  async create(input: CreateAmenityInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, updateFields),
        translations: translationsForInsert(input.translations, CATALOG_TEXT),
        amenitySlug: makeSlug(input.amenityName),
      }),
      'Amenity name or slug already exists',
    );
    return toAmenity(record.toObject());
  }

  async update(id: string, input: UpdateAmenityInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model
        .findOneAndUpdate(
          {
            _id: objectId(id),
            amenityStatus: { $ne: CatalogStatus.ARCHIVED },
          },
          translationUpdate(
            allowedUpdate(input, updateFields),
            input.translations,
            CATALOG_TEXT,
          ),
          { returnDocument: 'after', runValidators: true },
        )
        .lean(),
      'Amenity name or slug already exists',
    );
    if (!record) throw new NotFoundException('Editable amenity not found');
    return toAmenity(record);
  }

  async archive(id: string) {
    const model = await this.model();
    const record = await model
      .findByIdAndUpdate(
        objectId(id),
        { $set: { amenityStatus: CatalogStatus.ARCHIVED } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Amenity not found');
    return toAmenity(record);
  }

  async restore(id: string) {
    const model = await this.model();
    const record = await model
      .findOneAndUpdate(
        { _id: objectId(id), amenityStatus: CatalogStatus.ARCHIVED },
        { $set: { amenityStatus: CatalogStatus.ACTIVE } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Archived amenity not found');
    return toAmenity(record);
  }

  publicList(input: AmenityListInput, locale: Locale) {
    return this.list(input, CatalogStatus.ACTIVE, locale);
  }

  adminList(input: AdminAmenityListInput) {
    return this.list(input, input.status);
  }

  private async list(
    input: AmenityListInput,
    status?: CatalogStatus,
    locale?: Locale,
  ) {
    const model = await this.model();
    const result = await findCatalogPage(
      model,
      this.filters(input, status, locale),
      input,
      input.sort
        ? catalogSort('amenityName', input.sort)
        : ({ amenityOrder: 1, amenityName: 1, _id: 1 } as const),
    );
    return {
      ...result,
      items: result.items.map((row) => {
        const record = toAmenity(row);
        return locale
          ? localizedFields(record, locale, {
              name: 'amenityName',
              description: 'amenityDescription',
            })
          : record;
      }),
    };
  }

  private filters(
    input: AmenityListInput,
    status?: CatalogStatus,
    locale?: Locale,
  ) {
    return {
      ...(status && { amenityStatus: status }),

      ...localizedSearch(input.search, locale, ['amenityName', 'amenitySlug']),
    };
  }
}
