import {
  CatalogTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import {
  Field,
  Float,
  ID,
  InputType,
  OmitType,
  PartialType,
} from '@nestjs/graphql';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import {
  CatalogListInput,
  CatalogStatus,
  trimmed,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import { isIanaTimezone } from './city-timezone.js';

@InputType()
export class CreateCityInput {
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 100)
  cityName!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  cityImage?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  cityDescription?: string | null;

  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsIn([CatalogStatus.ACTIVE, CatalogStatus.INACTIVE])
  cityStatus?: CatalogStatus;

  @Field(() => ID)
  @IsMongoId()
  countryId!: string;

  @Field(() => Float)
  @IsNumber()
  @Min(-90)
  @Max(90)
  cityLatitude!: number;

  @Field(() => Float)
  @IsNumber()
  @Min(-180)
  @Max(180)
  cityLongitude!: number;

  @Field()
  @trimmed
  @ValidateBy({
    name: 'ianaTimezone',
    validator: {
      validate: isIanaTimezone,
      defaultMessage: () => 'cityTimezone must be an IANA time zone',
    },
  })
  cityTimezone!: string;

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  cityFeatured?: boolean;
}

@InputType()
export class UpdateCityInput extends PartialType(
  OmitType(CreateCityInput, ['countryId'] as const),
  { skipNullProperties: false },
) {}

@InputType()
export class CityListInput extends CatalogListInput {
  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  countryId?: string;

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  featured?: boolean;
}

@InputType()
export class AdminCityListInput extends CityListInput {
  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;
}
