import { parseArgs } from 'node:util';
import { withCatalogDatabase } from './catalog-script-database.js';
import { runHotelMediaUpdate } from './hotel-catalog/media-update.js';

try {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      apply: { type: 'boolean' },
      'expect-plan': { type: 'string' },
      'media-origin': { type: 'string' },
    },
  });
  if (
    (values.apply && values['dry-run']) ||
    (!values.apply && values['expect-plan'])
  )
    throw new Error('Specify dry run or explicit apply');
  const summary = await withCatalogDatabase((db) =>
    runHotelMediaUpdate(db, {
      origin: values['media-origin'],
      apply: values.apply,
      expectedPlan: values['expect-plan'],
    }),
  );
  console.log(JSON.stringify(summary, null, 2));
  if (summary.conflicts) process.exitCode = 1;
} catch {
  console.error(
    'Hotel media update stopped. Check configuration, manifest, CLI flags, and the reviewed plan hash.',
  );
  process.exitCode = 1;
}
