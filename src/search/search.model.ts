import { Field, Float, ID, Int, ObjectType } from '@nestjs/graphql';
import { Amenity } from '../amenity/amenity.model.js';
import { AvailableRoomOffer } from '../availability/availability.model.js';
import { Category } from '../category/category.model.js';
import { City } from '../city/city.model.js';
import { CatalogPage } from '../common/catalog/catalog.model.js';
import { Country } from '../country/country.model.js';
import { Hotel } from '../hotel/hotel.model.js';

@ObjectType()
class SearchHotelResult {
  @Field(() => Hotel)
  hotel!: Hotel;

  @Field(() => Country)
  country!: Country;

  @Field(() => City)
  city!: City;

  @Field(() => Category)
  category!: Category;

  @Field(() => [Amenity])
  amenities!: Amenity[];

  @Field(() => [AvailableRoomOffer])
  offers!: AvailableRoomOffer[];

  @Field(() => Int)
  offerCount!: number;

  @Field(() => Float, { nullable: true })
  distanceKm?: number;
}

@ObjectType()
export class HotelSearchPage extends CatalogPage {
  @Field(() => [SearchHotelResult])
  items!: SearchHotelResult[];

  @Field()
  dateAware!: boolean;
}

@ObjectType()
class CatalogSuggestion {
  @Field(() => ID)
  _id!: string;

  @Field()
  name!: string;

  @Field()
  slug!: string;

  @Field(() => String, { nullable: true })
  countrySlug?: string;
}

@ObjectType()
export class SearchSuggestions {
  @Field(() => [CatalogSuggestion])
  countries!: CatalogSuggestion[];

  @Field(() => [CatalogSuggestion])
  cities!: CatalogSuggestion[];

  @Field(() => [CatalogSuggestion])
  hotels!: CatalogSuggestion[];
}
