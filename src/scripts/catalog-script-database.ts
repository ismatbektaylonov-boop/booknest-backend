import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createConnection, type mongo } from 'mongoose';
import {
  validateEnvironment,
  type Environment,
} from '../config/environment.js';

export async function withCatalogDatabase<T>(
  operation: (db: mongo.Db, config: Environment) => Promise<T>,
) {
  const config = loadCatalogScriptEnvironment();
  if (!config.MONGODB_URI) throw new Error('MongoDB is not configured');

  const connection = createConnection(config.MONGODB_URI, {
    dbName: 'BookNest',
    serverSelectionTimeoutMS: 10000,
    autoCreate: false,
    autoIndex: false,
  });
  connection.on('error', () => {});
  try {
    await connection.asPromise();
    if (!connection.db) throw new Error('MongoDB is not connected');
    return await operation(connection.db, config);
  } finally {
    await connection.close().catch(() => {});
  }
}

export function loadCatalogScriptEnvironment() {
  const saved =
    process.env.NODE_ENV === 'test' || !existsSync('.env')
      ? {}
      : parseEnv(readFileSync('.env', 'utf8'));
  return validateEnvironment({ ...saved, ...process.env });
}
