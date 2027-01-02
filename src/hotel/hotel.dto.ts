import { isMediaReference } from '../media/media-path.js';
import {
  HotelManagerTranslationsInput,
  HotelTranslationsInput,
  TranslationInput,
} from '../i18n/translation.dto.js';
import {
  Field,
  Float,
  ID,
  InputType,
  Int,
  OmitType,
  PartialType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsBoolean,
  IsEmail,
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
import { HotelExperienceSectionInput } from '../hotel-brand/brand.dto.js';
import {
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import { HotelSort, HotelStatus } from './hotel.enums.js';
import {
  LOCAL_TIME,
  MAX_HOTEL_AMENITIES,
  MAX_HOTEL_IMAGES,
  validCoordinates,
} from './hotel.validation.js';

@InputType()
export class HotelLocationInput {
  @Field()
  @Equals('Point')
  type!: 'Point';

  @Field(() => [Float])
  @ValidateBy({
    name: 'hotelCoordinates',
    validator: {
      validate: validCoordinates,
      defaultMessage: () =>
        'coordinates must be [longitude, latitude] within valid ranges',
    },
  })
  coordinates!: number[];
}

@InputType()
export class HotelImageInput {
  @Field()
  @MaxLength(2048)
  @ValidateBy({
    name: 'catalogImageReference',
    validator: {
      validate: (value) => isMediaReference(value),
      defaultMessage: () => 'Image needs an HTTPS URL or a local catalog path',
    },
  })
  url!: string;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 180)
  alt!: string;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder!: number;

  @Field()
  @IsBoolean()
  isCover!: boolean;
}

@InputType()
export class HotelPoliciesInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  cancellationPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  childPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  petPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  smokingPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 2000)
  additionalInformation?: string | null;
}

@InputType()
export class UpdateMyHotelInput {
  @Field(() => [HotelExperienceSectionInput], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMaxSize(9)
  @ValidateNested({ each: true })
  @Type(() => HotelExperienceSectionInput)
  experienceSections?: HotelExperienceSectionInput[];

  @TranslationInput(() => HotelManagerTranslationsInput)
  translations?: HotelManagerTranslationsInput;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 4000)
  hotelDescription?: string | null;

  @Field(() => [HotelImageInput], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMaxSize(MAX_HOTEL_IMAGES)
  @ValidateNested({ each: true })
  @Type(() => HotelImageInput)
  hotelImages?: HotelImageInput[];

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMaxSize(MAX_HOTEL_AMENITIES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  hotelAmenities?: string[];

  @Field(() => HotelPoliciesInput, { nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => HotelPoliciesInput)
  hotelPolicies?: HotelPoliciesInput | null;
}

@InputType()
export class CreateHotelInput extends OmitType(UpdateMyHotelInput, [
  'translations',
] as const) {
  @TranslationInput(() => HotelTranslationsInput)
  translations?: HotelTranslationsInput;

  @Field()
  @trimmed
  @IsString()
  @Length(1, 120)
  hotelName!: string;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  @Max(5)
  hotelStars!: number;

  @Field(() => ID)
  @IsMongoId()
  countryId!: string;

  @Field(() => ID)
  @IsMongoId()
  cityId!: string;

  @Field(() => ID)
  @IsMongoId()
  categoryId!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsString()
  @Length(1, 300)
  hotelAddress?: string | null;

  @Field(() => HotelLocationInput, { nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => HotelLocationInput)
  hotelLocation?: HotelLocationInput | null;

  @Field(() => LocationPrecision, { nullable: true })
  @whenDefined
  @IsEnum(LocationPrecision)
  locationPrecision?: LocationPrecision;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true })
  hotelLocationSource?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @IsEmail()
  @MaxLength(254)
  hotelEmail?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @trimmed
  @Matches(/^\+[1-9][0-9]{6,14}$/, {
    message: 'hotelPhone must be an international number in E.164 format',
  })
  hotelPhone?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @MaxLength(2048)
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    disallow_auth: true,
  })
  hotelWebsite?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Matches(LOCAL_TIME)
  hotelCheckIn?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @Matches(LOCAL_TIME)
  hotelCheckOut?: string | null;

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  hotelFeatured?: boolean;
}

@InputType()
export class UpdateHotelByAdminInput extends PartialType(CreateHotelInput, {
  skipNullProperties: false,
}) {}

@InputType()
export class HotelListInput extends OmitType(CatalogListInput, [
  'sort',
] as const) {
  @Field(() => PropertyClassification, { nullable: true })
  @whenDefined
  @IsEnum(PropertyClassification)
  propertyClassification?: PropertyClassification;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  brandId?: string;
  @Field(() => HotelSort, { nullable: true })
  @whenDefined
  @IsEnum(HotelSort)
  sort?: HotelSort;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  countryId?: string;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  cityId?: string;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  categoryId?: string;

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HOTEL_AMENITIES)
  @ArrayUnique()
  @IsMongoId({ each: true })
  amenityIds?: string[];

  @Field(() => Int, { nullable: true })
  @whenDefined
  @IsInt()
  @Min(1)
  @Max(5)
  stars?: number;

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  featured?: boolean;
}

@InputType()
export class ManagedHotelListInput extends HotelListInput {
  @Field(() => HotelStatus, { nullable: true })
  @whenDefined
  @IsEnum(HotelStatus)
  status?: HotelStatus;
}
