import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { BookingService } from '../booking/booking.service.js';
import { DatabaseService } from '../database/database.service.js';

try {
  const limit = Number(process.argv[2] ?? 100);
  if (
    process.argv.length > 3 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500
  ) {
    throw new Error('Expected one integer batch size from 1 to 500');
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    abortOnError: false,
    logger: ['warn', 'error'],
  });
  try {
    await app.get(DatabaseService).waitForConnection();
    const count = await app.get(BookingService).cleanupExpired(limit);
    console.log(`Expired ${count} booking hold(s)`);
  } finally {
    await app.close();
  }
} catch {
  console.error(
    'Hold cleanup failed. Check the database connection and retry with a batch size from 1 to 500.',
  );
  process.exitCode = 1;
}
