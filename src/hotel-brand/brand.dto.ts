import { applyDecorators } from '@nestjs/common';
import {
  Field,
  ID,
  InputType,
  Int,
  OmitType,
  PartialType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import {
  CatalogListInput,
  trimmed,
  whenDefined,
} from '../common/catalog/catalog.dto.js';
import {
  CatalogTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import { isMediaReference } from '../media/media-path.js';
import {
  BrandStatus,
  HospitalityMediaCategory,
  HospitalityMediaProvenance,
  HotelExperienceKind,
} from './brand.enums.js';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function editorialText(max: number, optional = false) {
  return applyDecorators(
    Field(() => String, { nullable: optional }),
    ...(optional ? [IsOptional()] : []),
    trimmed,
    IsString(),
    Length(1, max),
  );
}

function localizedEdit(type: () => Function) {
  return applyDecorators(
    Field(type, { nullable: true }),
    whenDefined,
    ValidateNested(),
    Type(type),
  );
}

@InputType()
class BrandTextInput {
  @editorialText(120, true) name?: string | null;
  @editorialText(350, true) shortDescription?: string | null;
  @editorialText(4000, true) description?: string | null;
  @editorialText(180, true) tagline?: string | null;
  @editorialText(4000, true) story?: string | null;
  @editorialText(1000, true) philosophy?: string | null;
  @editorialText(500, true) disclosure?: string | null;
}

@InputType()
class BrandTranslationsInput {
  @localizedEdit(() => BrandTextInput) en?: BrandTextInput;
  @localizedEdit(() => BrandTextInput) uz?: BrandTextInput;
  @localizedEdit(() => BrandTextInput) ko?: BrandTextInput;
  @localizedEdit(() => BrandTextInput) ru?: BrandTextInput;
  @localizedEdit(() => BrandTextInput) ja?: BrandTextInput;
}

@InputType()
class BranchTextInput {
  @editorialText(1000, true) architecture?: string | null;
  @editorialText(1000, true) interior?: string | null;
  @editorialText(500, true) disclosure?: string | null;
}

@InputType()
class BranchTranslationsInput {
  @localizedEdit(() => BranchTextInput) en?: BranchTextInput;
  @localizedEdit(() => BranchTextInput) uz?: BranchTextInput;
  @localizedEdit(() => BranchTextInput) ko?: BranchTextInput;
  @localizedEdit(() => BranchTextInput) ru?: BranchTextInput;
  @localizedEdit(() => BranchTextInput) ja?: BranchTextInput;
}

function color() {
  return applyDecorators(Field(), Matches(/^#[a-fA-F0-9]{6}$/));
}

@InputType()
class HotelBrandDesignInput {
  @color() background!: string;
  @color() secondary!: string;
  @color() primary!: string;
  @color() accent!: string;
  @color() text!: string;
}

@InputType()
export class HospitalityMediaInput {
  @Field()
  @MaxLength(2048)
  @ValidateBy({
    name: 'hospitalityMediaReference',
    validator: { validate: (value) => isMediaReference(value) },
  })
  url!: string;

  @editorialText(180) alt!: string;

  @Field(() => HospitalityMediaCategory)
  @IsEnum(HospitalityMediaCategory)
  category!: HospitalityMediaCategory;

  @Field(() => HospitalityMediaProvenance)
  @IsEnum(HospitalityMediaProvenance)
  provenance!: HospitalityMediaProvenance;

  @editorialText(300) credit!: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @MaxLength(2048)
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true })
  sourceUrl?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @MaxLength(2048)
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true })
  licenseUrl?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @Matches(/^[a-f0-9]{64}$/)
  sha256?: string;
}

function mediaList() {
  return applyDecorators(
    Field(() => [HospitalityMediaInput], { nullable: true }),
    whenDefined,
    IsArray(),
    ArrayMaxSize(20),
    ValidateNested({ each: true }),
    Type(() => HospitalityMediaInput),
  );
}

@InputType()
export class HotelExperienceSectionInput {
  @Field(() => HotelExperienceKind)
  @IsEnum(HotelExperienceKind)
  kind!: HotelExperienceKind;

  @editorialText(120) title!: string;
  @editorialText(4000) description!: string;
  @TranslationInput(() => CatalogTranslationsInput)
  translations?: CatalogTranslationsInput;

  @mediaList() media?: HospitalityMediaInput[];
}

@InputType()
export class SetHotelBrandBranchInput {
  @Field(() => ID)
  @IsMongoId()
  brandId!: string;

  @Field()
  @MaxLength(120)
  @Matches(slug)
  slug!: string;

  @Field()
  @IsBoolean()
  flagship!: boolean;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  @Max(1000)
  displayOrder!: number;

  @editorialText(1000) architecture!: string;
  @editorialText(1000) interior!: string;
  @editorialText(500) disclosure!: string;

  @localizedEdit(() => BranchTranslationsInput)
  translations?: BranchTranslationsInput;
}

@InputType()
export class CreateHotelBrandInput {
  @Field()
  @MaxLength(120)
  @Matches(slug)
  slug!: string;

  @editorialText(120) name!: string;
  @editorialText(350) shortDescription!: string;
  @editorialText(4000) description!: string;
  @editorialText(180) tagline!: string;
  @editorialText(4000) story!: string;
  @editorialText(1000) philosophy!: string;
  @editorialText(500, true) disclosure?: string | null;

  @Field()
  @IsBoolean()
  isFictional!: boolean;

  @Field(() => HotelBrandDesignInput)
  @ValidateNested()
  @Type(() => HotelBrandDesignInput)
  design!: HotelBrandDesignInput;

  @mediaList() media?: HospitalityMediaInput[];

  @localizedEdit(() => BrandTranslationsInput)
  translations?: BrandTranslationsInput;
}

@InputType()
export class UpdateHotelBrandInput extends PartialType(
  OmitType(CreateHotelBrandInput, ['slug', 'isFictional'] as const),
  { skipNullProperties: false },
) {}

@InputType()
export class HotelBrandListInput extends CatalogListInput {}

@InputType()
export class ManagedHotelBrandListInput extends HotelBrandListInput {
  @Field(() => BrandStatus, { nullable: true })
  @whenDefined
  @IsEnum(BrandStatus)
  status?: BrandStatus;
}
