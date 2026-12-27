import { Injectable, NotFoundException } from '@nestjs/common';

import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import {
  allowedUpdate,
  catalogSort,
  findCatalogPage,
  literalSearch,
  makeSlug,
  objectId,
  rejectDuplicate,
} from '../common/catalog/catalog.js';
import { DatabaseService } from '../database/database.service.js';
import type {
  AdminCategoryListInput,
  CategoryListInput,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.dto.js';
import { CategorySchema } from './category.schema.js';

const updateFields = [
  'categoryName',
  'categoryDescription',
  'categoryImage',
  'categoryStatus',
  'categoryOrder',
] as const;

function toCategory<T extends { _id: { toHexString(): string } }>(record: T) {
  return { ...record, _id: record._id.toHexString() };
}

@Injectable()
export class CategoryService {
  constructor(private readonly database: DatabaseService) {}

  private model() {
    return this.database.getModel('Category', CategorySchema);
  }

  async create(input: CreateCategoryInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model.create({
        ...allowedUpdate(input, updateFields),
        categorySlug: makeSlug(input.categoryName),
      }),
      'Category name or slug already exists',
    );
    return toCategory(record.toObject());
  }

  async update(id: string, input: UpdateCategoryInput) {
    const model = await this.model();
    const record = await rejectDuplicate(
      model
        .findOneAndUpdate(
          {
            _id: objectId(id),
            categoryStatus: { $ne: CatalogStatus.ARCHIVED },
          },
          { $set: allowedUpdate(input, updateFields) },
          { returnDocument: 'after', runValidators: true },
        )
        .lean(),
      'Category name or slug already exists',
    );
    if (!record) throw new NotFoundException('Editable category not found');
    return toCategory(record);
  }

  async archive(id: string) {
    const model = await this.model();
    const record = await model
      .findByIdAndUpdate(
        objectId(id),
        { $set: { categoryStatus: CatalogStatus.ARCHIVED } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Category not found');
    return toCategory(record);
  }

  async restore(id: string) {
    const model = await this.model();
    const record = await model
      .findOneAndUpdate(
        { _id: objectId(id), categoryStatus: CatalogStatus.ARCHIVED },
        { $set: { categoryStatus: CatalogStatus.ACTIVE } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!record) throw new NotFoundException('Archived category not found');
    return toCategory(record);
  }

  publicList(input: CategoryListInput) {
    return this.list(input, CatalogStatus.ACTIVE);
  }

  adminList(input: AdminCategoryListInput) {
    return this.list(input, input.status);
  }

  private async list(input: CategoryListInput, status?: CatalogStatus) {
    const model = await this.model();
    const result = await findCatalogPage(
      model,
      this.filters(input, status),
      input,
      input.sort
        ? catalogSort('categoryName', input.sort)
        : ({ categoryOrder: 1, categoryName: 1, _id: 1 } as const),
    );
    return { ...result, items: result.items.map(toCategory) };
  }

  private filters(input: CategoryListInput, status?: CatalogStatus) {
    const pattern = literalSearch(input.search);
    return {
      ...(status && { categoryStatus: status }),

      ...(pattern && {
        $or: [{ categoryName: pattern }, { categorySlug: pattern }],
      }),
    };
  }
}
