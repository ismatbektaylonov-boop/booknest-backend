import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CategoryResolver } from './category.resolver.js';
import { CategoryService } from './category.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [CategoryService, CategoryResolver],
})
export class CategoryModule {}
