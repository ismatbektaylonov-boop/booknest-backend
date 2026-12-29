export function normalizeRoomNumber(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase();
}

export const ROOM_NUMBER = /^[\p{L}\p{N}][\p{L}\p{N} -]{0,31}$/u;
