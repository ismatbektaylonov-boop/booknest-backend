import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { HospitalityMedia } from '../hotel-brand/brand.model.js';
import { HotelImage } from '../hotel/hotel.model.js';
import { LocalMediaStorage } from './local-media.storage.js';

@Resolver(() => HotelImage)
export class MediaResolver {
  constructor(private readonly storage: LocalMediaStorage) {}

  @ResolveField(() => String)
  url(@Parent() image: HotelImage) {
    return this.storage.deliveryUrl(image.url);
  }
}

@Resolver(() => HospitalityMedia)
export class HospitalityMediaResolver {
  constructor(private readonly storage: LocalMediaStorage) {}

  @ResolveField(() => String)
  url(@Parent() image: HospitalityMedia) {
    return this.storage.deliveryUrl(image.url);
  }
}
