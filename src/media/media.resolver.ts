import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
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
