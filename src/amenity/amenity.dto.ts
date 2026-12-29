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
  Length,
  Max,
  Matches,
  Min,
} from 'class-validator';
import {
  CatalogListInput,
  CatalogStatus,
  trimmed,
  whenDefined,
} from '../common/catalog/catalog.dto.js';

@InputType()
export class CreateAmenityInput {
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 100)
  amenityName!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Matches(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, {
    message: 'amenityIcon must be a lowercase icon identifier',
  })
  @Length(1, 64)
  amenityIcon?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  amenityDescription?: string | null;

  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsIn([CatalogStatus.ACTIVE, CatalogStatus.INACTIVE])
  amenityStatus?: CatalogStatus;

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(0)
  @Max(100000)
  amenityOrder?: number;
}

@InputType()
export class UpdateAmenityInput extends PartialType(CreateAmenityInput, {
  skipNullProperties: false,
}) {}

@InputType()
export class AmenityListInput extends CatalogListInput {}

@InputType()
export class AdminAmenityListInput extends AmenityListInput {
  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;
}
