import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { LocalMediaStorage } from '../src/media/local-media.storage.js';
import { MediaModule } from '../src/media/media.module.js';

describe('public local media route', () => {
  let app: INestApplication<App>;
  let root: string;
  let storage: LocalMediaStorage;
  const image = Buffer.from(
    'UklGRj4AAABXRUJQVlA4IDIAAADQAQCdASoDAAIAAUAmJaACdLoB+AADsAD+8JCj/4cp8OU+HKf8OU/9QZ8tD5aH63AAAA==',
    'base64',
  );
  const integrity = {
    bytes: image.length,
    sha256: createHash('sha256').update(image).digest('hex'),
    contentType: 'image/webp',
  };
  const path = '/uploads/hotels/sample/cover.webp';

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'booknest-http-media-'));
    app = (
      await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({
            isGlobal: true,
            ignoreEnvFile: true,
            load: [
              () => ({
                MEDIA_STORAGE_ROOT: root,
                MEDIA_PUBLIC_BASE_URL: 'http://localhost:7005',
              }),
            ],
          }),
          MediaModule,
        ],
      }).compile()
    ).createNestApplication();
    await app.init();
    storage = app.get(LocalMediaStorage);
  });

  afterAll(async () => {
    await app?.close();
    if (root) await rm(root, { recursive: true, force: true });
  });

  it('installs immutable files, refuses conflicts and serves the image and safe caching headers', async () => {
    expect(await storage.store(path, image, integrity)).toBe('stored');
    expect(await storage.store(path, image, integrity)).toBe('unchanged');
    const changed = Buffer.from(image);
    changed[changed.length - 5] ^= 1;
    await expect(
      storage.store(path, changed, {
        ...integrity,
        sha256: createHash('sha256').update(changed).digest('hex'),
      }),
    ).rejects.toThrow(/conflicting file/);
    expect(await storage.verify(path, integrity)).toBe(true);
    const response = await request(app.getHttpServer()).get(path);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/webp');
    expect(response.headers['content-length']).toBe(String(image.length));
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toContain('must-revalidate');
    expect(response.body).toEqual(image);
    expect((await request(app.getHttpServer()).head(path)).status).toBe(200);
    expect(storage.deliveryUrl(path)).toBe('http://localhost:7005' + path);
    expect(
      storage.deliveryUrl('https://images.example.test/original.jpg'),
    ).toBe('https://images.example.test/original.jpg');
  });

  it('serves room-specific assets from nested hotel and room-type directories', async () => {
    const nested = '/uploads/rooms/sample/deluxe-twin/cover.webp';
    expect(await storage.store(nested, image, integrity)).toBe('stored');
    await expect(
      storage.requireLocalImages(
        [{ url: nested }],
        'rooms',
        'sample',
        'deluxe-twin',
      ),
    ).resolves.toBeUndefined();
    await expect(
      storage.requireLocalImages(
        [{ url: nested }],
        'rooms',
        'sample',
        'another-room',
      ),
    ).rejects.toThrow();
    expect((await request(app.getHttpServer()).get(nested)).status).toBe(200);
    expect(
      (
        await request(app.getHttpServer()).get(
          '/uploads/rooms/sample/deluxe-twin/%2e%2e%2fprivate.webp',
        )
      ).status,
    ).toBe(404);
  });

  it('serves authorized assets from the public brand directory', async () => {
    const brand = '/uploads/brands/sample/identity.webp';
    expect(await storage.store(brand, image, integrity)).toBe('stored');
    const response = await request(app.getHttpServer()).get(brand);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/webp');
    await expect(
      storage.requireLocalImages([{ url: brand }], 'brands', 'other'),
    ).rejects.toThrow(/different catalog item/);
  });

  it('rejects private files, encoded paths, symlinks, missing files, and damaged media', async () => {
    await storage.ensureDirectories();
    await mkdir(join(root, 'members', 'sample'));
    await mkdir(join(root, 'hotels', 'sample'), { recursive: true });
    await writeFile(join(root, 'members', 'sample', 'private.webp'), image);
    await writeFile(
      join(root, 'hotels', 'sample', '.env'),
      'PRIVATE_FIXTURE=1',
    );
    await writeFile(
      join(root, 'hotels', 'sample', 'broken.webp'),
      image.subarray(0, -1),
    );
    await writeFile(
      join(root, 'hotels', 'sample', 'oversize.webp'),
      Buffer.alloc(8 * 1024 * 1024 + 1),
    );
    await symlink(
      join(root, 'members', 'sample', 'private.webp'),
      join(root, 'hotels', 'sample', 'linked.webp'),
    );
    await symlink(
      join(root, 'members', 'sample'),
      join(root, 'hotels', 'linked'),
    );
    for (const url of [
      '/uploads/',
      '/uploads/hotels/sample/',
      '/uploads/hotels/sample/.env',
      '/uploads/hotels/sample/%2e%2e%2f%2e%2e%2fmembers%2fsample%2fprivate.webp',
      '/uploads/members/sample/private.webp',
      '/uploads/hotels/sample/linked.webp',
      '/uploads/hotels/linked/private.webp',
      '/uploads/hotels/sample/missing.webp',
      '/uploads/hotels/sample/broken.webp',
      '/uploads/hotels/sample/oversize.webp',
    ])
      expect((await request(app.getHttpServer()).get(url)).status).toBe(404);
    expect(
      await storage.verify('/uploads/hotels/sample/broken.webp', integrity),
    ).toBe(false);
  });
});
