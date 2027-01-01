import { parseArgs } from 'node:util';
import { LocalMediaStorage } from '../media/local-media.storage.js';
import { withCatalogDatabase } from './catalog-script-database.js';
import { runRoomCatalogSeed } from './room-catalog/seed.js';

try {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      apply: { type: 'boolean' },
      'expect-plan': { type: 'string' },
    },
  });
  if (
    (values.apply && values['dry-run']) ||
    (!values.apply && values['expect-plan'])
  )
    throw new Error('Use dry run or explicit apply with a reviewed hash');
  const result = await withCatalogDatabase((db, config) =>
    runRoomCatalogSeed(db, {
      media: new LocalMediaStorage(
        config.MEDIA_STORAGE_ROOT,
        config.MEDIA_PUBLIC_BASE_URL,
      ),
      apply: values.apply,
      expectedPlan: values['expect-plan'],
    }),
  );
  console.log(JSON.stringify(result, null, 2));
  if (result.conflicts) process.exitCode = 1;
} catch {
  console.error(
    'Room seed stopped. Check catalog validation, Atlas connectivity, and the reviewed plan.',
  );
  process.exitCode = 1;
}
