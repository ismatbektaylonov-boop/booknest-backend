import { Logger, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnvironment } from '../config/environment.js';
import { DatabaseModule } from '../database/database.module.js';
import { DatabaseService } from '../database/database.service.js';
import { seedAmenities } from './amenity-seed.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      validate: validateEnvironment,
    }),
    DatabaseModule,
  ],
})
class SeedAmenitiesModule {}

const logger = new Logger('AmenitySeed');
try {
  const app = await NestFactory.createApplicationContext(SeedAmenitiesModule, {
    abortOnError: false,
  });
  try {
    const database = app.get(DatabaseService);
    await database.waitForConnection();
    await seedAmenities(database);
    logger.log('Amenity seed completed');
  } finally {
    await app.close();
  }
} catch {
  logger.error(
    'Amenity seed failed. Check database access, indexes, and conflicting slugs.',
  );
  process.exitCode = 1;
}
