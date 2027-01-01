import { lstat, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_IMAGE_BYTES } from '../media/image-file.js';
import {
  LocalMediaStorage,
  matchesMediaIntegrity,
} from '../media/local-media.storage.js';
import { loadCatalogScriptEnvironment } from './catalog-script-database.js';
import { loadHotelManifest } from './hotel-catalog/manifest.js';
import { loadMediaManifest } from './hotel-catalog/media-manifest.js';

try {
  const source = process.argv[2];
  if (!source || process.argv.length !== 3)
    throw new Error('Expected the unpacked bundle directory');
  const root = await realpath(source);
  const config = loadCatalogScriptEnvironment();
  const storage = new LocalMediaStorage(
    config.MEDIA_STORAGE_ROOT,
    config.MEDIA_PUBLIC_BASE_URL,
  );
  const assets = loadMediaManifest(loadHotelManifest()).flatMap(
    ({ delivery }) =>
      delivery?.bundleFile
        ? [{ ...delivery, bundleFile: delivery.bundleFile }]
        : [],
  );
  const verified = [];
  for (const asset of assets) {
    const file = join(root, asset.bundleFile);
    const stat = await lstat(file);
    if (
      !stat.isFile() ||
      stat.size > MAX_IMAGE_BYTES ||
      stat.size !== asset.bytes ||
      (await realpath(file)) !== file
    )
      throw new Error('Invalid bundle file');
    const contents = await readFile(file);
    if (!matchesMediaIntegrity(contents, asset))
      throw new Error('Bundle checksum or image type does not match');
    verified.push({ asset, contents });
  }
  let stored = 0;
  for (const { asset, contents } of verified) {
    if ((await storage.store(asset.url, contents, asset)) === 'stored')
      stored++;
  }
  console.log(
    JSON.stringify({
      verified: verified.length,
      stored,
      unchanged: verified.length - stored,
    }),
  );
} catch {
  console.error(
    'Local photo import stopped. Check the unpacked bundle, file checksums, and storage conflicts.',
  );
  process.exitCode = 1;
}
