import { CatalogLocale } from '../i18n/catalog-locale.decorator.js';
import type { Locale } from '../i18n/locale.js';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public, Roles } from '../auth/auth.decorators.js';
import { MemberRole } from '../member/member.schema.js';
import {
  AdminCategoryListInput,
  CategoryListInput,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './category.dto.js';
import { Category, CategoryPage } from './category.model.js';
import { CategoryService } from './category.service.js';

@Resolver()
export class CategoryResolver {
  constructor(private readonly service: CategoryService) {}

  @Public()
  @Query(() => CategoryPage)
  getCategories(
    @Args('input', { defaultValue: {} }) input: CategoryListInput,
    @CatalogLocale() locale: Locale,
  ) {
    return this.service.publicList(input, locale);
  }

  @Roles(MemberRole.ADMIN)
  @Query(() => CategoryPage)
  getAllCategoriesByAdmin(
    @Args('input', { defaultValue: {} }) input: AdminCategoryListInput,
  ) {
    return this.service.adminList(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Category)
  createCategory(@Args('input') input: CreateCategoryInput) {
    return this.service.create(input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Category)
  updateCategory(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateCategoryInput,
  ) {
    return this.service.update(id, input);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Category)
  archiveCategory(@Args('id', { type: () => ID }) id: string) {
    return this.service.archive(id);
  }

  @Roles(MemberRole.ADMIN)
  @Mutation(() => Category)
  restoreCategory(@Args('id', { type: () => ID }) id: string) {
    return this.service.restore(id);
  }
}
