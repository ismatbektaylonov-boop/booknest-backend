import { randomBytes } from 'node:crypto';
import { validateEnvironment } from '../config/environment.js';
import {
  isMediaReference,
  mediaFilename,
  parsePublicMediaPath,
} from './media-path.js';

describe('catalog media configuration and paths', () => {
  const secrets = {
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64'),
    JWT_REFRESH_SECRET: randomBytes(48).toString('base64'),
  };

  it('uses a loopback development default and requires explicit HTTPS in production', () => {
    expect(validateEnvironment({ PORT: 7005 }).MEDIA_PUBLIC_BASE_URL).toBe(
      'http://localhost:7005',
    );
    expect(
      validateEnvironment({ MEDIA_PUBLIC_BASE_URL: 'http://127.0.0.1:7005' })
        .MEDIA_PUBLIC_BASE_URL,
    ).toBe('http://127.0.0.1:7005');
    for (const value of [
      undefined,
      'http://localhost:7005',
      'http://example.test',
      'https://media.example.test/uploads',
      'https://user:secret@media.example.test',
    ]) {
      expect(() =>
        validateEnvironment({
          ...secrets,
          NODE_ENV: 'production',
          MEDIA_PUBLIC_BASE_URL: value,
        }),
      ).toThrow(/MEDIA_PUBLIC_BASE_URL/);
    }
    expect(
      validateEnvironment({
        ...secrets,
        NODE_ENV: 'production',
        MEDIA_PUBLIC_BASE_URL: 'https://media.example.test',
      }).MEDIA_PUBLIC_BASE_URL,
    ).toBe('https://media.example.test');
    expect(() =>
      validateEnvironment({
        MEDIA_PUBLIC_BASE_URL: 'http://internal.example.test',
      }),
    ).toThrow(/MEDIA_PUBLIC_BASE_URL/);
  });

  it('normalizes names and preserves the external HTTPS validation rules', () => {
    expect(mediaFilename(' Hôtel / Façade 02 ', 'webp')).toBe(
      'hotel-facade-02.webp',
    );
    expect(() => mediaFilename('../..', 'webp')).toThrow();
    expect(
      isMediaReference('https://images.example.test/catalog/cover.jpg'),
    ).toBe(true);
    expect(
      isMediaReference('http://images.example.test/catalog/cover.jpg'),
    ).toBe(false);
    expect(
      isMediaReference('https://private@images.example.test/catalog/cover.jpg'),
    ).toBe(false);
    expect(
      isMediaReference('/uploads/hotels/the-savoy/cover.webp', 'hotels'),
    ).toBe(true);
    expect(
      isMediaReference('/uploads/hotels/the-savoy/cover.webp', 'rooms'),
    ).toBe(false);
    for (const invalid of [
      '/uploads/hotels/../cover.webp',
      '/uploads/hotels/the-savoy/.env',
      '/uploads/hotels/the-savoy/example.svg',
      '/uploads/hotels/the-savoy%2Fprivate/cover.webp',
      '/uploads/members/the-savoy/cover.webp',
      '/uploads/hotels/the-savoy/cover.webp\n',
    ])
      expect(parsePublicMediaPath(invalid)).toBeUndefined();
  });
});
