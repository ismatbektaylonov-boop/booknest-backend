import {
  CatalogTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import { Field, InputType, OmitType, PartialType } from '@nestjs/graphql';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
} from 'class-validator';
import {
  CatalogListInput,
  CatalogStatus,
  trimmed,
  whenDefined,
  uppercased,
} from '../common/catalog/catalog.dto.js';
import { COUNTRY_CODES, CURRENCY_CODES } from './country-codes.js';

@InputType()
export class CreateCountryInput {
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 100)
  countryName!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  countryImage?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  countryDescription?: string | null;

  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsIn([CatalogStatus.ACTIVE, CatalogStatus.INACTIVE])
  countryStatus?: CatalogStatus;

  @Field()
  @uppercased
  @IsIn(COUNTRY_CODES)
  countryCode!: string;

  @Field()
  @uppercased
  @IsIn(CURRENCY_CODES)
  countryCurrency!: string;

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  countryFeatured?: boolean;
}

@InputType()
export class UpdateCountryInput extends PartialType(
  OmitType(CreateCountryInput, ['countryCode'] as const),
  { skipNullProperties: false },
) {}

@InputType()
export class CountryListInput extends CatalogListInput {
  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  featured?: boolean;
}

@InputType()
export class AdminCountryListInput extends CountryListInput {
  @Field(() => CatalogStatus, { nullable: true })
  @whenDefined
  @IsEnum(CatalogStatus)
  status?: CatalogStatus;
}
