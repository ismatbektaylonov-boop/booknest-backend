import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnvironment } from '../config/environment.js';
import { DatabaseModule } from '../database/database.module.js';
import { DatabaseService } from '../database/database.service.js';
import { seedDestinations } from './destination-seed.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    DatabaseModule,
  ],
})
class SeedDestinationsModule {}

const logger = new Logger('DestinationSeed');
try {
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
} catch {
  logger.error(
    'Destination seed failed. Check database access, indexes, and conflicting slugs.',
  );
  process.exitCode = 1;
}
