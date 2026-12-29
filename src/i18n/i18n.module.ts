import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { I18nService } from './i18n.service.js';

@Module({
  imports: [AuthModule],
  providers: [I18nService],
  exports: [I18nService],
})
export class I18nModule {}
