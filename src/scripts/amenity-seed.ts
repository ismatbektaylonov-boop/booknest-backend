import {
  AMENITY_NAME_COLLATION,
  AmenitySchema,
} from '../amenity/amenity.schema.js';
import type { DatabaseService } from '../database/database.service.js';
import { insertIfMissing } from './insert-if-missing.js';

const amenities = [
  ['Free Wi-Fi', 'free-wi-fi', 'wifi'],
  ['Swimming Pool', 'swimming-pool', 'waves'],
  ['Fitness Center', 'fitness-center', 'dumbbell'],
  ['Restaurant', 'restaurant', 'utensils'],
  ['Parking', 'parking', 'square-parking'],
  ['Spa & Wellness', 'spa-wellness', 'flower-2'],
  ['Airport Transfer', 'airport-transfer', 'plane'],
  ['Breakfast', 'breakfast', 'coffee'],
  ['Air Conditioning', 'air-conditioning', 'snowflake'],
  ['Room Service', 'room-service', 'bell'],
  ['Accessibility', 'accessibility', 'accessibility'],
  ['Pet Friendly', 'pet-friendly', 'paw-print'],
] as const;

export async function seedAmenities(database: DatabaseService) {
  const model = await database.getModel('Amenity', AmenitySchema);
  for (const [
    index,
    [amenityName, amenitySlug, amenityIcon],
  ] of amenities.entries()) {
    await insertIfMissing(
      model,
      { $or: [{ amenitySlug }, { amenityName }] },
      { amenityName, amenitySlug, amenityIcon, amenityOrder: index + 1 },
      AMENITY_NAME_COLLATION,
    );
  }
}
