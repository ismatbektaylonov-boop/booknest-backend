import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnvironment } from '../config/environment.js';
import { DatabaseModule } from '../database/database.module.js';
import { DatabaseService } from '../database/database.service.js';
import { withCatalogDatabase } from './catalog-script-database.js';
import { previewDestinationSeed } from './destination-plan.js';
import { seedDestinations } from './destination-seed.js';

const logger = new Logger('DestinationSeed');

async function applySeed() {
  @Module({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
      DatabaseModule,
    ],
  })
  class SeedDestinationsModule {}

  const app = await NestFactory.createApplicationContext(
    SeedDestinationsModule,
    { abortOnError: false },
  );
  try {
    const database = app.get(DatabaseService);
    await database.waitForConnection();
    await seedDestinations(database);
    logger.log('Destination and category seed completed');
  } finally {
    await app.close();
  }
}

try {
  const flags = process.argv.slice(2);
  if (
    flags.length > 1 ||
    flags.some((flag) => !['--apply', '--dry-run'].includes(flag))
  ) {
    throw new Error('Invalid destination seed options');
  }
  if (flags[0] === '--dry-run') {
    const plan = await withCatalogDatabase(previewDestinationSeed);
    console.log(
      JSON.stringify(
        { mode: 'dry-run', database: 'BookNest', ...plan },
        null,
        2,
      ),
    );
    if (plan.conflicts.countries.length || plan.conflicts.categories.length) {
      process.exitCode = 1;
    }
  } else {
    await applySeed();
  }
} catch {
  logger.error(
    'Destination seed failed. Check options, database access, indexes, and conflicting slugs.',
  );
  process.exitCode = 1;
}
