import { createHash } from 'node:crypto';
import { loadHotelManifest } from './manifest.js';
import { approvedMediaOrigin, loadMediaManifest } from './media-manifest.js';
import { probeMediaDelivery } from './media-probe.js';

const catalog = loadHotelManifest();
const hotel = catalog[0].slug;
const photo = {
  hotelKey: hotel,
  hotelSlug: hotel,
  originalUrl: 'https://photos.example.test/original.jpg',
  originalSha256: '0'.repeat(64),
  sourcePage: 'https://photos.example.test/file/original',
  author: 'Fixture photographer',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  attribution: 'Fixture photographer under CC BY-SA 4.0',
  subjectEvidence:
    'Fixture identifies the hotel with its catalog property name.',
  alt: 'Fixture hotel entrance',
  role: 'cover',
  width: 1920,
  height: 1280,
  contentType: 'image/jpeg',
  verifiedOn: '2027-01-01',
};
const webp = Buffer.from(
  'RIFF1234WEBPVP8 image fixture that matches the approved bytes',
);
const delivered = {
  sha256: createHash('sha256').update(webp).digest('hex'),
  bytes: webp.byteLength,
  url: 'https://media.example.test/a.webp',
  width: 1200,
  height: 800,
  contentType: 'image/webp' as const,
};

describe('hotel media provenance', () => {
  it('validates the license, date, dimensions, and both property identifiers', () => {
    expect(loadMediaManifest(catalog, [photo])).toHaveLength(1);
    for (const edit of [
      { hotelSlug: catalog[1].slug },
      { width: 600 },
      { verifiedOn: '2027-02-31' },
      { license: 'CC BY-NC 4.0' },
      {
        licenseUrl: 'https://creativecommons.org.evil.test/licenses/by-sa/4.0/',
      },
      { originalUrl: 'https://user:token@photos.example.test/original.jpg' },
      { originalUrl: 'http://photos.example.test/original.jpg' },
      { delivery: { ...delivered, height: 1600 } },
    ])
      expect(() =>
        loadMediaManifest(catalog, [{ ...photo, ...edit }]),
      ).toThrow();
  });

  it('detects duplicate originals, source pages, and hotlinked or expiring delivery URLs', () => {
    expect(() =>
      loadMediaManifest(catalog, [
        photo,
        {
          ...photo,
          hotelSlug: catalog[1].slug,
          hotelKey: catalog[1].slug,
          originalUrl: 'https://photos.example.test/%6Friginal.jpg',
        },
      ]),
    ).toThrow(/Duplicate/);
    expect(() =>
      loadMediaManifest(catalog, [
        {
          ...photo,
          delivery: { ...delivered, url: photo.originalUrl },
        },
      ]),
    ).toThrow(/Duplicate/);
    expect(() =>
      loadMediaManifest(catalog, [
        {
          ...photo,
          delivery: { ...delivered, url: delivered.url + '?token=fixture' },
        },
      ]),
    ).toThrow();
    expect(() => approvedMediaOrigin('https://upload.wikimedia.org')).toThrow();
  });
});

describe('hotel media delivery probe', () => {
  it('accepts the declared media only when the response contains the correct signature', async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(webp, {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      }),
    );
    await expect(probeMediaDelivery(delivered, request)).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith(
      delivered.url,
      expect.objectContaining({
        redirect: 'error',
      }),
    );
  });

  it('rejects 404, HTML masquerading as an image, mismatched media, and connection failures', async () => {
    for (const response of [
      new Response(webp.subarray(0, 37), {
        headers: { 'content-type': 'image/webp' },
      }),
      new Response(Buffer.concat([webp.subarray(0, -1), Buffer.from('x')]), {
        headers: { 'content-type': 'image/webp' },
      }),
      new Response('gone', {
        status: 404,
        headers: { 'content-type': 'image/webp' },
      }),
      new Response('<html>placeholder</html>', {
        headers: { 'content-type': 'image/webp' },
      }),
      new Response('RIFF1234WEBPVP8', {
        headers: { 'content-type': 'image/png' },
      }),
    ])
      await expect(
        probeMediaDelivery(delivered, vi.fn().mockResolvedValue(response)),
      ).resolves.toBe(false);
    await expect(
      probeMediaDelivery(
        delivered,
        vi.fn().mockRejectedValue(new Error('Unavailable')),
      ),
    ).resolves.toBe(false);
  });
});
