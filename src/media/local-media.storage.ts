import { BadRequestException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import {
  link,
  lstat,
  mkdir,
  open,
  realpath,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { detectImageType, MAX_IMAGE_BYTES } from './image-file.js';
import {
  parsePublicMediaPath,
  PUBLIC_MEDIA_AREAS,
  type PublicMediaArea,
} from './media-path.js';

export type MediaIntegrity = {
  bytes: number;
  sha256: string;
  contentType: string;
};

export function matchesMediaIntegrity(bytes: Buffer, expected: MediaIntegrity) {
  return (
    bytes.length === expected.bytes &&
    detectImageType(bytes) === expected.contentType &&
    createHash('sha256').update(bytes).digest('hex') === expected.sha256
  );
}

export class LocalMediaStorage {
  private readonly root: string;

  constructor(
    root: string,
    private readonly publicBaseUrl: string,
  ) {
    this.root = resolve(root);
  }

  private async directory(path: string, create: boolean, mode = 0o750) {
    if (create) await mkdir(path, { recursive: true, mode });
    const status = await lstat(path);
    if (!status.isDirectory() || status.isSymbolicLink())
      throw new Error('Invalid media directory');
  }

  async ensureDirectories() {
    await this.directory(this.root, true);
    const root = await realpath(this.root);
    for (const area of PUBLIC_MEDIA_AREAS)
      await this.directory(join(root, area), true);
    await this.directory(join(root, 'members'), true, 0o700);
  }

  deliveryUrl(reference: string) {
    return parsePublicMediaPath(reference)
      ? new URL(reference, this.publicBaseUrl).href
      : reference;
  }

  private async locate(path: string, create = false) {
    const asset = parsePublicMediaPath(path);
    if (!asset) throw new Error('Invalid public media path');
    await this.directory(this.root, false);
    const root = await realpath(this.root);
    const area = join(root, asset.area);
    await this.directory(area, false);
    const owner = join(area, asset.owner);
    await this.directory(owner, create);
    const directory = asset.roomType ? join(owner, asset.roomType) : owner;
    if (asset.roomType) await this.directory(directory, create);
    if ((await realpath(directory)) !== directory)
      throw new Error('Invalid media directory');
    return {
      filename: join(directory, asset.filename),
      contentType: asset.contentType,
    };
  }

  async read(path: string) {
    try {
      const { filename, contentType } = await this.locate(path);
      // Reject linked files and open without following a symlink swapped into place.
      const status = await lstat(filename);
      if (!status.isFile() || status.nlink !== 1) return;
      const handle = await open(
        filename,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      );
      try {
        const file = await handle.stat();
        if (
          !file.isFile() ||
          file.nlink !== 1 ||
          file.size < 32 ||
          file.size > MAX_IMAGE_BYTES ||
          file.ino !== status.ino ||
          file.dev !== status.dev
        )
          return;
        const bytes = Buffer.alloc(file.size);
        let offset = 0;
        while (offset < bytes.length) {
          const { bytesRead } = await handle.read(
            bytes,
            offset,
            bytes.length - offset,
            offset,
          );
          if (!bytesRead) return;
          offset += bytesRead;
        }
        if (detectImageType(bytes) !== contentType) return;
        return { bytes, contentType };
      } finally {
        await handle.close();
      }
    } catch {
      return undefined;
    }
  }

  async verify(path: string, expected: MediaIntegrity) {
    const asset = await this.read(path);
    return !!asset && matchesMediaIntegrity(asset.bytes, expected);
  }

  async requireLocalImages(
    images: readonly { url: string }[] | undefined,
    area: PublicMediaArea,
    owner: string,
    roomType?: string,
  ) {
    for (const { url } of images ?? []) {
      const path = parsePublicMediaPath(url);
      if (
        path &&
        (path.area !== area ||
          (path.roomType
            ? path.owner !== owner || path.roomType !== roomType
            : path.owner !== (roomType ? owner + '-' + roomType : owner)) ||
          !(await this.read(url)))
      ) {
        throw new BadRequestException(
          'Local image is missing, invalid, or belongs to a different catalog item',
        );
      }
    }
  }

  async store(path: string, bytes: Buffer, expected: MediaIntegrity) {
    const asset = parsePublicMediaPath(path);
    if (
      !asset ||
      expected.contentType !== asset.contentType ||
      !matchesMediaIntegrity(bytes, expected)
    ) {
      throw new Error('Invalid local image or checksum');
    }
    await this.ensureDirectories();
    const { filename } = await this.locate(path, true);
    const temporary = join(dirname(filename), '.' + randomUUID() + '.tmp');
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o640 });
    try {
      try {
        await link(temporary, filename);
      } catch (error) {
        if (
          typeof error === 'object' &&
          error &&
          'code' in error &&
          error.code === 'EEXIST' &&
          (await this.verify(path, expected))
        )
          return 'unchanged';
        throw new Error('Local image installation refused a conflicting file');
      }
      return 'stored';
    } finally {
      await unlink(temporary);
    }
  }
}
