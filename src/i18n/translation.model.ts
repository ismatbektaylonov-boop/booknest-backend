import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
class CatalogTranslation {
  @Field(() => String, { nullable: true }) name?: string | null;
  @Field(() => String, { nullable: true }) description?: string | null;
}

@ObjectType()
export class CatalogTranslations {
  @Field(() => CatalogTranslation, { nullable: true }) en?: CatalogTranslation;
  @Field(() => CatalogTranslation, { nullable: true }) uz?: CatalogTranslation;
  @Field(() => CatalogTranslation, { nullable: true }) ko?: CatalogTranslation;
  @Field(() => CatalogTranslation, { nullable: true }) ru?: CatalogTranslation;
  @Field(() => CatalogTranslation, { nullable: true }) ja?: CatalogTranslation;
}

@ObjectType()
class HotelTranslation extends CatalogTranslation {
  @Field(() => String, { nullable: true }) cancellationPolicy?: string | null;
  @Field(() => String, { nullable: true }) childPolicy?: string | null;
  @Field(() => String, { nullable: true }) petPolicy?: string | null;
  @Field(() => String, { nullable: true }) smokingPolicy?: string | null;
  @Field(() => String, { nullable: true }) additionalInformation?:
    string | null;
}

@ObjectType()
export class HotelTranslations {
  @Field(() => HotelTranslation, { nullable: true }) en?: HotelTranslation;
  @Field(() => HotelTranslation, { nullable: true }) uz?: HotelTranslation;
  @Field(() => HotelTranslation, { nullable: true }) ko?: HotelTranslation;
  @Field(() => HotelTranslation, { nullable: true }) ru?: HotelTranslation;
  @Field(() => HotelTranslation, { nullable: true }) ja?: HotelTranslation;
}
