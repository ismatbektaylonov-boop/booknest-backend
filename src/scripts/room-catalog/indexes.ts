import type { mongo, Schema } from 'mongoose';
import { RoomSchema } from '../../room/room.schema.js';
import { RoomTypeSchema } from '../../room-type/room-type.schema.js';

const collections: [string, Schema][] = [
  ['roomtypes', RoomTypeSchema],
  ['rooms', RoomSchema],
];

export async function roomCatalogIndexes(db: mongo.Db) {
  const indexes = [];
  const conflicts: string[] = [];
  for (const [collection, schema] of collections) {
    const expected = schema.indexes().map(([keys, options]) => ({
      key: keys as mongo.IndexDescription['key'],
      name: Object.entries(keys)
        .map(([field, order]) => field + '_' + String(order))
        .join('_'),
      ...(options.unique ? { unique: true } : {}),
      ...(options.partialFilterExpression
        ? { partialFilterExpression: options.partialFilterExpression }
        : {}),
    }));
    let actual: mongo.IndexDescriptionInfo[] = [];
    try {
      actual = await db.collection(collection).listIndexes().toArray();
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 26))
        throw error;
    }
    const missing = expected.filter((index) => {
      const matching = actual.filter(
        (entry) => JSON.stringify(entry.key) === JSON.stringify(index.key),
      );
      const equivalent = matching.some(
        (entry) =>
          Boolean(entry.unique) === Boolean(index.unique) &&
          JSON.stringify(entry.partialFilterExpression) ===
            JSON.stringify(index.partialFilterExpression) &&
          !entry.sparse &&
          !entry.hidden &&
          !entry.collation &&
          entry.expireAfterSeconds === undefined,
      );
      if (equivalent) return false;
      if (matching.length || actual.some((entry) => entry.name === index.name))
        conflicts.push(collection + ' index conflicts with ' + index.name);
      return true;
    });
    indexes.push({ collection, exists: actual.length > 0, missing });
  }
  return { indexes, conflicts };
}
