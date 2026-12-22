import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIGRATIONS_FOLDER } from './migrate.ts';

// drizzle-kit puts quotes around type names it does not know, which turns
// `geography(Point, 4326)` into a missing type. Runs after every `pnpm generate`.
const QUOTED_GEOGRAPHY = /"(geography\([A-Za-z]+, \d+\))"/g;

for (const file of readdirSync(MIGRATIONS_FOLDER).filter((name) => name.endsWith('.sql'))) {
  const path = join(MIGRATIONS_FOLDER, file);
  const sql = readFileSync(path, 'utf8');
  const fixed = sql.replace(QUOTED_GEOGRAPHY, '$1');
  if (fixed !== sql) {
    writeFileSync(path, fixed);
    console.info(`Unquoted geography types in ${file}`);
  }
}
