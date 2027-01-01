import type { ImageType } from './media-path.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function detectImageType(bytes: Buffer): ImageType | undefined {
  if (bytes.length < 32 || bytes.length > MAX_IMAGE_BYTES) return;
  if (
    bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) &&
    bytes.subarray(-2).equals(Buffer.from([255, 217]))
  )
    return 'image/jpeg';
  if (
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.toString('latin1', 12, 16) === 'IHDR' &&
    bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))
  )
    return 'image/png';
  if (
    bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.toString('latin1', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('latin1', 12, 16)) &&
    bytes.readUInt32LE(4) === bytes.length - 8 &&
    bytes.readUInt32LE(16) <= bytes.length - 20
  )
    return 'image/webp';
  const fileTypeLength = bytes.readUInt32BE(0);
  if (
    bytes.toString('latin1', 4, 8) === 'ftyp' &&
    fileTypeLength >= 16 &&
    fileTypeLength < bytes.length
  ) {
    for (let offset = 8; offset + 4 <= fileTypeLength; offset += 4) {
      if (
        offset !== 12 &&
        ['avif', 'avis'].includes(bytes.toString('latin1', offset, offset + 4))
      )
        return 'image/avif';
    }
  }
}
