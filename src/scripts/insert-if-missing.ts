import type { Model, QueryFilter } from 'mongoose';
import { duplicateKey } from '../common/catalog/catalog.js';

export async function insertIfMissing<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  fields: object,
  collation?: { locale: string; strength: 2 },
) {
  const now = new Date();
  try {
    return await model
      .findOneAndUpdate(
        filter,
        { $setOnInsert: { ...fields, createdAt: now, updatedAt: now } },
        {
          upsert: true,
          timestamps: false,
          returnDocument: 'after',
          runValidators: true,
          collation,
        },
      )
      .orFail()
      .lean();
  } catch (error) {
    if (duplicateKey(error)) {
      const existing = await model.findOne(filter, null, { collation }).lean();
      if (existing) return existing;
    }
    throw error;
  }
}
