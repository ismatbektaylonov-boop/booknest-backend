import { createHash } from 'node:crypto';
import type { MediaDelivery } from './media-manifest.js';

function hasExpectedSignature(
  prefix: Buffer,
  contentType: MediaDelivery['contentType'],
) {
  if (contentType === 'image/jpeg')
    return prefix.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (contentType === 'image/png')
    return prefix
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (contentType === 'image/webp')
    return (
      prefix.toString('ascii', 0, 4) === 'RIFF' &&
      prefix.toString('ascii', 8, 12) === 'WEBP'
    );
  return (
    prefix.toString('ascii', 4, 8) === 'ftyp' &&
    /avif|avis/.test(prefix.toString('ascii', 8))
  );
}

export async function probeMediaDelivery(
  asset: MediaDelivery,
  request = fetch,
) {
  try {
    const response = await request(asset.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    const stream = response.body?.getReader();
    if (!stream) return false;
    try {
      if (
        response.status !== 200 ||
        response.headers.get('content-type')?.split(';')[0].toLowerCase() !==
          asset.contentType
      )
        return false;
      const prefix = Buffer.alloc(32);
      const hash = createHash('sha256');
      let bytes = 0;
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        if (bytes + value.length > asset.bytes) return false;
        if (bytes < prefix.length)
          prefix.set(value.subarray(0, prefix.length - bytes), bytes);
        bytes += value.length;
        hash.update(value);
      }
      return (
        bytes === asset.bytes &&
        hasExpectedSignature(prefix, asset.contentType) &&
        hash.digest('hex') === asset.sha256
      );
    } finally {
      await stream.cancel().catch(() => {});
    }
  } catch {
    return false;
  }
}
