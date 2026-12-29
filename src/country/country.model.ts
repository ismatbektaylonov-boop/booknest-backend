import { CatalogTranslations } from '../i18n/translation.model.js';
import { Field, ObjectType } from '@nestjs/graphql';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';

@ObjectType()
export class Country extends CatalogRecord {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
  @Field() countryName!: string;
  @Field() countrySlug!: string;
  @Field(() => String, { nullable: true }) countryDescription?: string | null;
  @Field(() => String, { nullable: true }) countryImage?: string | null;
  @Field(() => CatalogStatus) countryStatus!: CatalogStatus;
  @Field() countryCode!: string;
  @Field() countryCurrency!: string;
  @Field() countryFeatured!: boolean;
}

@ObjectType()
export class CountryPage extends CatalogPage {
  @Field(() => [Country]) items!: Country[];
}
