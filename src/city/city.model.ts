import { CatalogTranslations } from '../i18n/translation.model.js';
import { Field, Float, ID, ObjectType } from '@nestjs/graphql';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';

@ObjectType()
export class City extends CatalogRecord {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
  @Field() cityName!: string;
  @Field() citySlug!: string;
  @Field(() => String, { nullable: true }) cityDescription?: string | null;
  @Field(() => String, { nullable: true }) cityImage?: string | null;
  @Field(() => CatalogStatus) cityStatus!: CatalogStatus;
  @Field(() => ID) countryId!: string;
  @Field(() => Float) cityLatitude!: number;
  @Field(() => Float) cityLongitude!: number;
  @Field() cityTimezone!: string;
  @Field() cityFeatured!: boolean;
}

@ObjectType()
export class CityPage extends CatalogPage {
  @Field(() => [City]) items!: City[];
}
