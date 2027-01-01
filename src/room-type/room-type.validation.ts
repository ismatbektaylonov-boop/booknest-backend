import { isMediaReference } from '../media/media-path.js';
import { validGallery } from '../hotel/hotel.validation.js';

export const MAX_GUESTS = 20;

export function validCapacity(input: {
  roomMaxAdults: number;
  roomMaxChildren: number;
  roomMaxGuests: number;
}) {
  const {
    roomMaxAdults: adults,
    roomMaxChildren: children,
    roomMaxGuests: guests,
  } = input;
  return (
    [adults, children, guests].every(Number.isInteger) &&
    adults >= 1 &&
    children >= 0 &&
    guests <= MAX_GUESTS &&
    adults <= guests &&
    children < guests &&
    guests <= adults + children
  );
}

export function validMinorAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function hasPublishableGallery(
  images: readonly { url: string; isCover: boolean }[],
) {
  return (
    validGallery(images) &&
    images.some(
      (image) => image.isCover && isMediaReference(image.url, 'rooms'),
    )
  );
}
