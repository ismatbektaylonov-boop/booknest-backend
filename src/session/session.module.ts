import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}
