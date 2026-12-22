import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIGRATIONS_FOLDER } from './migrate.ts';

// `pnpm generate [drizzle-kit options]`: generates a migration, then unquotes geography types.
// drizzle-kit quotes type names it does not know, which turns `geography(Point, 4326)` into a
// type that does not exist.
const QUOTED_GEOGRAPHY = /"(geography\([A-Za-z]+, \d+\))"/g;

execFileSync('drizzle-kit', ['generate', ...process.argv.slice(2)], { stdio: 'inherit' });

for (const file of readdirSync(MIGRATIONS_FOLDER).filter((name) => name.endsWith('.sql'))) {
  const path = join(MIGRATIONS_FOLDER, file);
  const sql = readFileSync(path, 'utf8');
  const fixed = sql.replace(QUOTED_GEOGRAPHY, '$1');
  if (fixed !== sql) {
    writeFileSync(path, fixed);
    console.info(`Unquoted geography types in ${file}`);
  }
}
