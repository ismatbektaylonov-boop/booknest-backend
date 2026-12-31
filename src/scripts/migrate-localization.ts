import { withCatalogDatabase } from './catalog-script-database.js';
import { localizeCatalogSeeds } from './catalog-localization.js';

try {
  const flags = process.argv.slice(2);
  if (
    flags.length > 1 ||
    flags.some((flag) => !['--apply', '--dry-run'].includes(flag))
  ) {
    throw new Error('Invalid migration options');
  }
  const apply = flags[0] === '--apply';
  const summary = await withCatalogDatabase((db) =>
    localizeCatalogSeeds(db, { apply }),
  );
  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        database: 'BookNest',
        collections: summary,
      },
      null,
      2,
    ),
  );
} catch {
  console.error(
    'Catalog localization failed. Check configuration, connectivity, and migration options.',
  );
  process.exitCode = 1;
}
