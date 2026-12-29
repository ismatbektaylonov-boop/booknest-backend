import { CatalogTranslations } from '../i18n/translation.model.js';
import { Field, Int, ObjectType } from '@nestjs/graphql';
import { CatalogStatus } from '../common/catalog/catalog.dto.js';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';

@ObjectType()
export class Amenity extends CatalogRecord {
  @Field(() => CatalogTranslations, { nullable: true })
  translations?: CatalogTranslations;
  @Field() amenityName!: string;
  @Field() amenitySlug!: string;
  @Field(() => String, { nullable: true }) amenityDescription?: string | null;
  @Field(() => String, { nullable: true }) amenityIcon?: string | null;
  @Field(() => CatalogStatus) amenityStatus!: CatalogStatus;
  @Field(() => Int) amenityOrder!: number;
}

@ObjectType()
export class AmenityPage extends CatalogPage {
  @Field(() => [Amenity]) items!: Amenity[];
}
