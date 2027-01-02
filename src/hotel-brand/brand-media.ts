import { BadRequestException } from '@nestjs/common';
import type { LocalMediaStorage } from '../media/local-media.storage.js';
import { parsePublicMediaPath } from '../media/media-path.js';
import type { HospitalityMedia } from './brand.model.js';
import { HospitalityMediaProvenance } from './brand.enums.js';

export async function validateHospitalityMedia(
  storage: LocalMediaStorage,
  assets: readonly HospitalityMedia[],
  area: 'brands' | 'hotels',
  owner: string,
) {
  if (new Set(assets.map((asset) => asset.url)).size !== assets.length)
    throw new BadRequestException('Media URLs must be unique');
  await storage.requireLocalImages(assets, area, owner);
  for (const asset of assets) {
    const local = parsePublicMediaPath(asset.url);
    if (
      asset.provenance === HospitalityMediaProvenance.LICENSED_PHOTOGRAPH &&
      (!asset.sourceUrl || !asset.licenseUrl)
    )
      throw new BadRequestException(
        'Licensed photographs require source and license evidence',
      );
    if (
      asset.provenance === HospitalityMediaProvenance.AI_GENERATED_CONCEPT &&
      !local
    )
      throw new BadRequestException(
        'Concept renders must use local media storage',
      );
    if (local) {
      const file = await storage.read(asset.url);
      if (
        !file ||
        !asset.sha256 ||
        !(await storage.verify(asset.url, {
          bytes: file.bytes.length,
          contentType: local.contentType,
          sha256: asset.sha256,
        }))
      ) {
        throw new BadRequestException(
          'Local media requires a matching SHA-256 checksum',
        );
      }
    }
  }
}
