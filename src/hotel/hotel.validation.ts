import {
  LocationPrecision,
  PropertyClassification,
} from '../hotel-brand/brand.enums.js';
import { isMediaReference } from '../media/media-path.js';

export const MAX_HOTEL_IMAGES = 20;
export const MAX_HOTEL_AMENITIES = 40;
export const LOCAL_TIME = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export function validCoordinates(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [longitude, latitude] = value;
  return (
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180 &&
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90
  );
}

export function validGallery(
  images: readonly { url: string; isCover: boolean }[],
): boolean {
  return (
    images.length <= MAX_HOTEL_IMAGES &&
    images.filter((image) => image.isCover).length <= 1 &&
    new Set(images.map((image) => image.url)).size === images.length
  );
}

export function hotelPublicationIssues(hotel: {
  propertyClassification?: PropertyClassification | null;
  locationPrecision?: LocationPrecision | null;
  hotelStars?: number | null;
  hotelDescription?: string | null;
  hotelAddress?: string | null;
  hotelLocation?: unknown;
  hotelCheckIn?: string | null;
  hotelCheckOut?: string | null;
  hotelImages: readonly { url: string; isCover: boolean }[];
}): string[] {
  const issues: string[] = [];
  if (
    hotel.hotelStars == null ||
    !Number.isInteger(hotel.hotelStars) ||
    hotel.hotelStars < 1 ||
    hotel.hotelStars > 5
  ) {
    issues.push('Publication requires a star classification from 1 to 5');
  }
  const isConcept =
    hotel.propertyClassification === PropertyClassification.BRAND_DEMO;
  if (
    isConcept &&
    (hotel.hotelAddress ||
      hotel.hotelLocation ||
      hotel.locationPrecision !== LocationPrecision.CITY_LEVEL)
  )
    issues.push(
      'Fictional branches must use only their catalog city as a location',
    );
  if (
    !hotel.hotelDescription ||
    (!isConcept && (!hotel.hotelAddress || !hotel.hotelLocation)) ||
    !hotel.hotelCheckIn ||
    !hotel.hotelCheckOut
  ) {
    issues.push(
      isConcept
        ? 'Concept publication requires a description and check-in and check-out times'
        : 'Publication requires a description, address, location, and check-in and check-out times',
    );
  }
  const cover = hotel.hotelImages.find((image) => image.isCover);
  if (
    !cover ||
    !isMediaReference(cover.url, 'hotels') ||
    !validGallery(hotel.hotelImages)
  ) {
    issues.push('Publication requires one HTTPS or local cover image');
  }
  return issues;
}
