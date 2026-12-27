import { Field, InputType, Int, registerEnumType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export enum CatalogStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum CatalogSort {
  NAME_ASC = 'NAME_ASC',
  NAME_DESC = 'NAME_DESC',
  NEWEST = 'NEWEST',
}

registerEnumType(CatalogStatus, { name: 'CatalogStatus' });
registerEnumType(CatalogSort, { name: 'CatalogSort' });

export const whenDefined = ValidateIf(
  (_, value: unknown) => value !== undefined,
);
export const trimmed = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);
export const uppercased = Transform(({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const code = value.trim();
  return /^[a-zA-Z]+$/.test(code) ? code.toUpperCase() : code;
});

@InputType({ isAbstract: true })
export class CatalogListInput {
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

  @Field(() => String, { nullable: true })
  @whenDefined
  @trimmed
  @IsString()
  @Length(1, 80)
  search?: string;

  @Field(() => CatalogSort, { nullable: true })
  @whenDefined
  @IsEnum(CatalogSort)
  sort?: CatalogSort;
}
