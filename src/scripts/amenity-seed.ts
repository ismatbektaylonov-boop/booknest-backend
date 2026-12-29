import { localizeCatalogSeeds } from './catalog-localization.js';
import { amenities } from './amenity-data.js';
import {
  AMENITY_NAME_COLLATION,
  AmenitySchema,
} from '../amenity/amenity.schema.js';
import type { DatabaseService } from '../database/database.service.js';
import { insertIfMissing } from './insert-if-missing.js';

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
  const db = model.db.db;
  if (!db) throw new Error('MongoDB is not connected');
  await localizeCatalogSeeds(db, { apply: true, group: 'amenities' });
}
