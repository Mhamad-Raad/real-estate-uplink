import { execFileSync } from 'node:child_process';
import { MIGRATIONS_FOLDER } from './migrate.ts';

// Fails when the schema has changes no migration holds yet: it generates, then asks git whether
// the migrations folder changed. CI runs it on a clean checkout.
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });
const changes = () => git('status', '--porcelain', '--', MIGRATIONS_FOLDER).trim();

if (changes() !== '') {
  console.error('The migrations folder has uncommitted changes. Commit them, then check again.');
  process.exit(1);
}
execFileSync('node', ['src/generate-cli.ts', '--name=schema_drift'], { stdio: 'inherit' });
const drift = changes();
if (drift !== '') {
  // The folder was clean before, so this removes only what the check itself generated.
  git('checkout', '--', MIGRATIONS_FOLDER);
  git('clean', '--force', '--quiet', '--', MIGRATIONS_FOLDER);
  console.error(
    `The schema has changes without a migration. Run \`pnpm --filter @uplink/db generate\` and commit.\nThe check generated (and removed again):\n${drift}`,
  );
  process.exit(1);
}
console.info('Migrations match the schema.');
