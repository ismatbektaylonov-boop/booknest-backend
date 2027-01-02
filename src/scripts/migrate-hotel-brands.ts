import { parseArgs } from 'node:util';
import { migrateHotelBrandCatalog } from './brand-catalog/migration.js';
import { withCatalogDatabase } from './catalog-script-database.js';

try {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean' },
      apply: { type: 'boolean' },
      'expect-plan': { type: 'string' },
    },
  });
  if (
    (values['dry-run'] && values.apply) ||
    (!values.apply && values['expect-plan'])
  )
    throw new Error(
      'Choose dry run or explicit apply with a reviewed plan hash',
    );
  const plan = await withCatalogDatabase((db) =>
    migrateHotelBrandCatalog(db, {
      apply: values.apply,
      expectedPlan: values['expect-plan'],
    }),
  );
  console.log(JSON.stringify(plan, null, 2));
  if (plan.conflicts.length) process.exitCode = 1;
} catch {
  console.error(
    'Hotel brand catalog migration stopped. Check connectivity, CLI flags, and the reviewed plan.',
  );
  process.exitCode = 1;
}
