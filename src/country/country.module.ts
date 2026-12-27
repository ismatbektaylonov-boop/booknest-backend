import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';

import { CountryResolver } from './country.resolver.js';
import { CountryService } from './country.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [CountryService, CountryResolver],
  exports: [CountryService],
})
export class CountryModule {}
