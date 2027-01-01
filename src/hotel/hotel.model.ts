import { HotelTranslations } from '../i18n/translation.model.js';
import { Field, Float, ID, Int, ObjectType } from '@nestjs/graphql';
import { CatalogPage, CatalogRecord } from '../common/catalog/catalog.model.js';
import { HotelStatus } from './hotel.enums.js';

@ObjectType()
class HotelLocation {
  @Field() type!: string;
  @Field(() => [Float]) coordinates!: number[];
}

@ObjectType()
export class HotelImage {
  @Field() url!: string;
  @Field() alt!: string;
  @Field(() => Int) sortOrder!: number;
  @Field() isCover!: boolean;
}

@ObjectType()
class HotelPolicies {
  @Field(() => String, { nullable: true }) cancellationPolicy?: string | null;
  @Field(() => String, { nullable: true }) childPolicy?: string | null;
  @Field(() => String, { nullable: true }) petPolicy?: string | null;
  @Field(() => String, { nullable: true }) smokingPolicy?: string | null;
  @Field(() => String, { nullable: true }) additionalInformation?:
    string | null;
}

@ObjectType({ isAbstract: true })
abstract class HotelFields extends CatalogRecord {
  @Field() hotelName!: string;
  @Field() hotelSlug!: string;
  @Field(() => String, { nullable: true }) hotelDescription?: string | null;
  @Field(() => HotelStatus) hotelStatus!: HotelStatus;
  @Field(() => ID) countryId!: string;
  @Field(() => ID) cityId!: string;
  @Field(() => ID) categoryId!: string;
  @Field(() => String, { nullable: true }) hotelTimezone?: string | null;
  @Field(() => String, { nullable: true }) hotelAddress?: string | null;
  @Field(() => HotelLocation, { nullable: true })
  hotelLocation?: HotelLocation | null;
  @Field(() => [HotelImage]) hotelImages!: HotelImage[];
  @Field(() => [ID]) hotelAmenities!: string[];
  @Field(() => String, { nullable: true }) hotelEmail?: string | null;
  @Field(() => String, { nullable: true }) hotelPhone?: string | null;
  @Field(() => String, { nullable: true }) hotelWebsite?: string | null;
  @Field(() => String, { nullable: true }) hotelCheckIn?: string | null;
  @Field(() => String, { nullable: true }) hotelCheckOut?: string | null;
  @Field(() => HotelPolicies, { nullable: true })
  hotelPolicies?: HotelPolicies | null;
  @Field() hotelFeatured!: boolean;
}

@ObjectType()
export class Hotel extends HotelFields {
  @Field(() => Int) hotelStars!: number;
}

@ObjectType()
export class ManagedHotel extends HotelFields {
  @Field(() => Int, { nullable: true }) hotelStars?: number | null;
  @Field(() => HotelTranslations, { nullable: true })
  translations?: HotelTranslations;
  @Field(() => ID, { nullable: true }) managerId?: string | null;
}

@ObjectType()
export class HotelPage extends CatalogPage {
  @Field(() => [Hotel]) items!: Hotel[];
}

@ObjectType()
export class ManagedHotelPage extends CatalogPage {
  @Field(() => [ManagedHotel]) items!: ManagedHotel[];
}
