import { execFileSync } from 'node:child_process';
import { MIGRATIONS_FOLDER } from './migrate.ts';

// Fails when the schema has changes no migration holds yet: it generates, then asks git whether
// the migrations folder changed. CI runs it on a clean checkout.
execFileSync('node', ['src/generate-cli.ts', '--name=schema_drift'], { stdio: 'inherit' });
const changed = execFileSync('git', ['status', '--porcelain', '--', MIGRATIONS_FOLDER], {
  encoding: 'utf8',
});
if (changed.trim() !== '') {
  console.error(
    `The schema has changes without a migration. Run \`pnpm --filter @uplink/db generate\` and commit:\n${changed}`,
  );
  process.exit(1);
}
console.info('Migrations match the schema.');
