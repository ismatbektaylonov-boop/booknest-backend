import { CatalogTranslations } from '../i18n/translation.model.js';
import { Field, Int, ObjectType } from '@nestjs/graphql';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';

@ObjectType()
export class Category extends CatalogRecord {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
  @Field() categoryName!: string;
  @Field() categorySlug!: string;
  @Field(() => String, { nullable: true }) categoryDescription?: string | null;
  @Field(() => String, { nullable: true }) categoryImage?: string | null;
  @Field(() => CatalogStatus) categoryStatus!: CatalogStatus;
  @Field(() => Int) categoryOrder!: number;
}

@ObjectType()
export class CategoryPage extends CatalogPage {
  @Field(() => [Category]) items!: Category[];
}
