import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CountryModule } from '../country/country.module.js';
import { CityResolver } from './city.resolver.js';
import { CityService } from './city.service.js';

@Module({
  imports: [DatabaseModule, CountryModule],
  providers: [CityService, CityResolver],
})
export class CityModule {}
