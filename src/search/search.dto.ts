import { PropertyClassification } from '../hotel-brand/brand.enums.js';
import {
  Field,
  Float,
  ID,
  InputType,
  Int,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNumber,
  IsObject,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { OfferFiltersInput } from '../availability/availability.dto.js';
import { trimmed, whenDefined } from '../common/catalog/catalog.dto.js';

export enum SearchSort {
  NEWEST = 'NEWEST',
  NAME_ASC = 'NAME_ASC',
  NAME_DESC = 'NAME_DESC',
  PRICE_ASC = 'PRICE_ASC',
  PRICE_DESC = 'PRICE_DESC',
  STARS_DESC = 'STARS_DESC',
  DISTANCE_ASC = 'DISTANCE_ASC',
}

registerEnumType(SearchSort, { name: 'SearchSort' });

@InputType()
class SearchGeoInput {
  @Field(() => Float)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Field(() => Float)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @Field(() => Float)
  @IsNumber()
  @Min(0.1)
  @Max(1000)
  radiusKm!: number;
}

@InputType()
export class SearchHotelsInput extends OfferFiltersInput {
  @Field(() => PropertyClassification, { nullable: true })
  @whenDefined
  @IsEnum(PropertyClassification)
  propertyClassification?: PropertyClassification;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  brandId?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 80)
  destination?: string;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  countryId?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 180)
  countrySlug?: string;

  @Field(() => ID, { nullable: true })
  @whenDefined
  @IsMongoId()
  cityId?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 180)
  citySlug?: string;

  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 80)
  hotelName?: string;

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  categoryIds?: string[];

  @Field(() => [ID], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsMongoId({ each: true })
  hotelAmenityIds?: string[];

  @Field(() => [Int], { nullable: true })
  @whenDefined
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(5, { each: true })
  stars?: number[];

  @Field(() => Boolean, { nullable: true })
  @whenDefined
  @IsBoolean()
  featured?: boolean;

  @Field(() => SearchGeoInput, { nullable: true })
  @whenDefined
  @IsObject()
  @ValidateNested()
  @Type(() => SearchGeoInput)
  geo?: SearchGeoInput;

  @Field(() => SearchSort, { defaultValue: SearchSort.NEWEST })
  @IsEnum(SearchSort)
  sort = SearchSort.NEWEST;

  @Field(() => Int, { defaultValue: 1 })
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @Field(() => Int, { defaultValue: 20 })
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
}

@InputType()
export class SearchSuggestionsInput {
  @Field()
  @trimmed
  @IsString()
  @Length(1, 80)
  search!: string;

  @Field(() => Int, { defaultValue: 5 })
  @IsInt()
  @Min(1)
  @Max(10)
  limit = 5;
}
