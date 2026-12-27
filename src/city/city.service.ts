import { Injectable, NotFoundException } from '@nestjs/common';
import type { InferSchemaType, PipelineStage, Types } from 'mongoose';
import { CountryService } from '../country/country.service.js';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  catalogSort,
  findCatalogPage,
  literalSearch,
  makeSlug,
  objectId,
  rejectDuplicate,
  validatedSlug,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import type {
  AdminCityListInput,
  CityListInput,
  CreateCityInput,
  UpdateCityInput,
} from './city.dto.js';
import { CitySchema } from './city.schema.js';

type CityRecord = InferSchemaType<typeof CitySchema> & { _id: Types.ObjectId };
const updateFields = [
  'cityName',
  'cityDescription',
  'cityImage',
  'cityStatus',
  'cityLatitude',
  'cityLongitude',
  'cityTimezone',
  'cityFeatured',
] as const;

function toCity<
  T extends {
    _id: { toHexString(): string };
    countryId: { toHexString(): string };
  },
>(record: T) {
  return {
    ...record,
    _id: record._id.toHexString(),
    countryId: record.countryId.toHexString(),
  };
}

@Injectable()
export class CityService {
  constructor(
    private readonly database: DatabaseService,
    private readonly countries: CountryService,
  ) {}

  private model() {
    return this.database.getModel('City', CitySchema);
  }

  async create(input: CreateCityInput) {
    const countryId = objectId(input.countryId);
    await this.countries.requireExisting(countryId);
    const model = await this.model();
    const record = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, updateFields),
        countryId,
        citySlug: makeSlug(input.cityName),
      }),
      'City slug already exists in this country',
    );
    return toCity(record.toObject());
  }

  async update(id: string, input: UpdateCityInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model
        .findOneAndUpdate(
          { _id: objectId(id), cityStatus: { $ne: CatalogStatus.ARCHIVED } },
          { $set: allowedUpdate(input, updateFields) },
          { returnDocument: 'after', runValidators: true },
        )
        .lean(),
      'City slug already exists in this country',
    );
    if (!record) throw new NotFoundException('Editable city not found');
    return toCity(record);
  }

  async archive(id: string) {
    const model = await this.model();
    const record = await model
      .findByIdAndUpdate(
        objectId(id),
        { $set: { cityStatus: CatalogStatus.ARCHIVED } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('City not found');
    return toCity(record);
  }

  async restore(id: string) {
    const model = await this.model();
    const record = await model
      .findOneAndUpdate(
        { _id: objectId(id), cityStatus: CatalogStatus.ARCHIVED },
        { $set: { cityStatus: CatalogStatus.ACTIVE } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Archived city not found');
    return toCity(record);
  }

  async publicList(input: CityListInput, featured = input.featured) {
    const model = await this.model();
    const [result] = await model.aggregate<{
      items: CityRecord[];
      counts: { total: number }[];
    }>([
      { $match: this.filters(input, CatalogStatus.ACTIVE, featured) },
      { $sort: catalogSort('cityName', input.sort) },
      ...this.activeCountry(),
      {
        $facet: {
          items: [
            { $skip: (input.page - 1) * input.pageSize },
            { $limit: input.pageSize },
          ],
          counts: [{ $count: 'total' }],
        },
      },
    ]);
    return {
      items: result.items.map(toCity),
      total: result.counts[0]?.total ?? 0,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  adminList(input: AdminCityListInput) {
    return this.list(input, input.status);
  }

  private async list(input: CityListInput, status?: CatalogStatus) {
    const model = await this.model();
    const result = await findCatalogPage(
      model,
      this.filters(input, status),
      input,
      catalogSort('cityName', input.sort),
    );
    return { ...result, items: result.items.map(toCity) };
  }

  private filters(
    input: CityListInput,
    status?: CatalogStatus,
    featured = input.featured,
  ) {
    const pattern = literalSearch(input.search);
    return {
      ...(status && { cityStatus: status }),
      ...(featured !== undefined && { cityFeatured: featured }),
      ...(input.countryId && { countryId: objectId(input.countryId) }),
      ...(pattern && { $or: [{ cityName: pattern }, { citySlug: pattern }] }),
    };
  }

  async bySlug(countrySlug: string, citySlug: string) {
    const country = await this.countries.bySlug(countrySlug);
    const model = await this.model();
    const [city] = await model.aggregate<CityRecord>([
      {
        $match: {
          countryId: objectId(country._id),
          citySlug: validatedSlug(citySlug),
          cityStatus: CatalogStatus.ACTIVE,
        },
      },
      ...this.activeCountry(),
      { $limit: 1 },
    ]);
    if (!city) throw new NotFoundException('City not found');
    return toCity(city);
  }

  private activeCountry(): PipelineStage[] {
    return [
      {
        $lookup: {
          from: 'countries',
          localField: 'countryId',
          foreignField: '_id',
          pipeline: [
            { $match: { countryStatus: CatalogStatus.ACTIVE } },
            { $project: { _id: 1 } },
          ],
          as: 'activeCountry',
        },
      },
      { $match: { 'activeCountry.0': { $exists: true } } },
      { $unset: 'activeCountry' },
    ];
  }
}
