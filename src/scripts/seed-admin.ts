import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { PasswordService } from '../auth/password.service.js';
import {
  validateEnvironment,
  type Environment,
} from '../config/environment.js';
import { DatabaseModule } from '../database/database.module.js';
import { DatabaseService } from '../database/database.service.js';
import { seedAdmin } from '../member/admin-seed.js';
import { MemberModule } from '../member/member.module.js';
import { MemberService } from '../member/member.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    DatabaseModule,
    MemberModule,
  ],
  providers: [PasswordService],
})
class SeedModule {}

const logger = new Logger('AdminSeed');
try {
  const app = await NestFactory.createApplicationContext(SeedModule, {
    abortOnError: false,
  });
  try {
    const config = app.get(ConfigService<Environment, true>);
    await app.get(DatabaseService).waitForConnection();
    const created = await seedAdmin(
      app.get(MemberService),
      app.get(PasswordService),
      config.get('ADMIN_EMAIL', { infer: true }),
      config.get('ADMIN_PASSWORD', { infer: true }),
      config.get('ADMIN_NICK', { infer: true }),
    );
    logger.log(
      created ? 'Administrator created' : 'Administrator already exists',
    );
  } finally {
    await app.close();
  }
} catch {
  logger.error(
    'Administrator seed failed. Check the database and seed configuration and confirm the email is available.',
  );
  process.exitCode = 1;
}
