import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createConnection } from 'mongoose';
import { validateEnvironment } from '../config/environment.js';
import { localizeCatalogSeeds } from './catalog-localization.js';

let connection;
try {
  const flags = process.argv.slice(2);
  if (
    flags.length > 1 ||
    flags.some((flag) => !['--apply', '--dry-run'].includes(flag))
  ) {
    throw new Error('Invalid migration options');
  }
  const apply = flags[0] === '--apply';
  const saved =
    process.env.NODE_ENV === 'test' || !existsSync('.env')
      ? {}
      : parseEnv(readFileSync('.env', 'utf8'));
  const config = validateEnvironment({ ...saved, ...process.env });
  if (!config.MONGODB_URI) throw new Error('MongoDB is not configured');
  connection = createConnection(config.MONGODB_URI, {
    dbName: 'BookNest',
    serverSelectionTimeoutMS: 10000,
    autoCreate: false,
    autoIndex: false,
  });
  connection.on('error', () => {});
  await connection.asPromise();
  if (!connection.db) throw new Error('MongoDB is not connected');
  const summary = await localizeCatalogSeeds(connection.db, { apply });
  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        database: 'BookNest',
        collections: summary,
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    'Catalog localization failed. Check configuration, connectivity, and migration options.',
  );
  process.exitCode = 1;
} finally {
  await connection?.close().catch(() => {});
}
