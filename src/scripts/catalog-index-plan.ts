import type { mongo, Schema } from 'mongoose';

export async function planCatalogIndexes(
  db: mongo.Db,
  collection: string,
  entries: ReturnType<Schema['indexes']>,
) {
  const expected = entries.map(([keys, options]) => ({
    key: keys as mongo.IndexDescription['key'],
    name:
      options.name ??
      Object.entries(keys)
        .map(([key, order]) => key + '_' + String(order))
        .join('_'),
    ...(options.unique && { unique: true }),
    ...(options.partialFilterExpression && {
      partialFilterExpression: options.partialFilterExpression,
    }),
  }));
  let current: mongo.IndexDescriptionInfo[] = [];
  try {
    current = await db.collection(collection).listIndexes().toArray();
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 26))
      throw error;
  }
  const conflicts: string[] = [];
  const missing = expected.filter((index) => {
    const matching = current.filter(
      (item) => JSON.stringify(item.key) === JSON.stringify(index.key),
    );
    if (
      matching.some(
        (item) =>
          Boolean(item.unique) === Boolean(index.unique) &&
          JSON.stringify(item.partialFilterExpression) ===
            JSON.stringify(index.partialFilterExpression) &&
          !item.sparse &&
          !item.hidden &&
          !item.collation &&
          item.expireAfterSeconds === undefined,
      )
    )
      return false;
    if (matching.length || current.some((item) => item.name === index.name))
      conflicts.push(collection + ' index conflicts with ' + index.name);
    return true;
  });
  return { collection, exists: current.length > 0, missing, conflicts };
}
