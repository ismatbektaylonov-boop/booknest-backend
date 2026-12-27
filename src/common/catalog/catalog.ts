import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  isObjectIdOrHexString,
  Types,
  type Model,
  type QueryFilter,
} from 'mongoose';
import { CatalogSort, type CatalogListInput } from './catalog.dto.js';

const slugPattern =
  /^(?:[\p{L}\p{N}][\p{L}\p{N}\p{M}]*)(?:-[\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*$/u;

export function validatedSlug(slug: string) {
  if (slug.length > 180 || !slugPattern.test(slug))
    throw new BadRequestException('Invalid slug');
  return slug;
}

export function makeSlug(name: string) {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .normalize('NFC');
  return validatedSlug(slug);
}

export function objectId(id: string) {
  if (!isObjectIdOrHexString(id)) throw new BadRequestException('Invalid ID');
  return new Types.ObjectId(id);
}

export function literalSearch(search?: string) {
  if (!search) return undefined;
  return new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

export function catalogSort(
  nameField: string,
  sort?: CatalogSort,
): Record<string, 1 | -1> {
  if (sort === CatalogSort.NEWEST) return { createdAt: -1, _id: -1 };
  return { [nameField]: sort === CatalogSort.NAME_DESC ? -1 : 1, _id: 1 };
}

export async function findCatalogPage<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  { page, pageSize }: CatalogListInput,
  sort: Record<string, 1 | -1>,
) {
  const [items, total] = await Promise.all([
    model
      .find(filter)
      .sort(sort)
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    model.countDocuments(filter),
  ]);
  return { items, total, page, pageSize };
}

export function duplicateKey(error: unknown) {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 11000
  );
}

export async function rejectDuplicate<T>(
  operation: PromiseLike<T>,
  message: string,
) {
  try {
    return await operation;
  } catch (error) {
    if (duplicateKey(error)) throw new ConflictException(message);
    throw error;
  }
}

export function allowedUpdate<T extends object>(
  input: T,
  fields: readonly (keyof T)[],
) {
  return Object.fromEntries(
    fields.flatMap((key) =>
      input[key] === undefined ? [] : [[key, input[key]]],
    ),
  );
}
