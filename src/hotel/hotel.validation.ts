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
