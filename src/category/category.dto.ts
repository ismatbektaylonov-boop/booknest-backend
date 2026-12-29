import {
  CatalogTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import { Field, InputType, Int, PartialType } from '@nestjs/graphql';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CatalogListInput,
  CatalogStatus,
  trimmed,
  whenDefined,
} from '../common/catalog/catalog.dto.js';

@InputType()
export class CreateCategoryInput {
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 100)
  categoryName!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  categoryImage?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  categoryDescription?: string | null;

  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsIn([CatalogStatus.ACTIVE, CatalogStatus.INACTIVE])
  categoryStatus?: CatalogStatus;

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(0)
  @Max(100000)
  categoryOrder?: number;
}

@InputType()
export class UpdateCategoryInput extends PartialType(CreateCategoryInput, {
  skipNullProperties: false,
}) {}

@InputType()
export class CategoryListInput extends CatalogListInput {}

@InputType()
export class AdminCategoryListInput extends CategoryListInput {
  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;
}
