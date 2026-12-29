import { Field, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { whenDefined } from '../common/catalog/catalog.dto.js';

const normalizedText = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().normalize('NFC') : value,
);

export function TranslationInput(
  type: () => new () => object,
): PropertyDecorator {
  return (target, property) => {
    Field(type, { nullable: true })(target, property);
    whenDefined(target, property);
    IsObject()(target, property);
    ValidateNested()(target, property);
    Type(type)(target, property);
  };
}

@InputType()
export class CatalogTranslationInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 120)
  name?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 4000)
  description?: string | null;
}

@InputType()
export class CatalogTranslationsInput {
  @TranslationInput(() => CatalogTranslationInput)
  en?: CatalogTranslationInput;

  @TranslationInput(() => CatalogTranslationInput)
  uz?: CatalogTranslationInput;

  @TranslationInput(() => CatalogTranslationInput)
  ko?: CatalogTranslationInput;

  @TranslationInput(() => CatalogTranslationInput)
  ru?: CatalogTranslationInput;

  @TranslationInput(() => CatalogTranslationInput)
  ja?: CatalogTranslationInput;
}

@InputType()
export class HotelManagerTranslationInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 4000)
  description?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 2000)
  cancellationPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 2000)
  childPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 2000)
  petPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 2000)
  smokingPolicy?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 2000)
  additionalInformation?: string | null;
}

@InputType()
export class HotelManagerTranslationsInput {
  @TranslationInput(() => HotelManagerTranslationInput)
  en?: HotelManagerTranslationInput;

  @TranslationInput(() => HotelManagerTranslationInput)
  uz?: HotelManagerTranslationInput;

  @TranslationInput(() => HotelManagerTranslationInput)
  ko?: HotelManagerTranslationInput;

  @TranslationInput(() => HotelManagerTranslationInput)
  ru?: HotelManagerTranslationInput;

  @TranslationInput(() => HotelManagerTranslationInput)
  ja?: HotelManagerTranslationInput;
}

@InputType()
export class HotelTranslationInput extends HotelManagerTranslationInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @normalizedText
  @IsString()
  @Length(1, 120)
  name?: string | null;
}

@InputType()
export class HotelTranslationsInput {
  @TranslationInput(() => HotelTranslationInput)
  en?: HotelTranslationInput;

  @TranslationInput(() => HotelTranslationInput)
  uz?: HotelTranslationInput;

  @TranslationInput(() => HotelTranslationInput)
  ko?: HotelTranslationInput;

  @TranslationInput(() => HotelTranslationInput)
  ru?: HotelTranslationInput;

  @TranslationInput(() => HotelTranslationInput)
  ja?: HotelTranslationInput;
}
