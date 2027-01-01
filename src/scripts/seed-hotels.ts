import { withCatalogDatabase } from './catalog-script-database.js';
import { runHotelCatalogSeed } from './hotel-catalog/seed.js';

try {
  const flags = process.argv.slice(2);
  if (
    flags.length > 1 ||
    flags.some((flag) => !['--apply', '--dry-run'].includes(flag))
  ) {
    throw new Error('Invalid hotel seed options');
  }
  const summary = await withCatalogDatabase((db) =>
    runHotelCatalogSeed(db, flags[0] === '--apply'),
  );
  console.log(JSON.stringify(summary, null, 2));
  if (summary.conflicts) process.exitCode = 1;
} catch {
  console.error(
    'Hotel catalog seed failed. Check configuration, options, and manifest validation.',
  );
  process.exitCode = 1;
}
