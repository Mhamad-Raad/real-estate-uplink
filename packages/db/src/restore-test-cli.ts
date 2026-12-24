import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DockerCommandError } from './backup/docker.ts';
import { parseMaxAgeHours, RestoreTestError } from './backup/restore-checks.ts';
import { runRestoreTest } from './backup/restore-test.ts';

// The local stack by default; on a server, point it at that server's compose file, given from the
// repo root (`UPLINK_COMPOSE_FILE=infra/staging/compose.yml`).
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const composeFile = resolve(
  repoRoot,
  process.env.UPLINK_COMPOSE_FILE ?? 'infra/docker/compose.local.yml',
);

try {
  const report = await runRestoreTest({
    composeFile,
    // Servers set 26: a nightly backup plus two hours of slack.
    maxAgeHours: parseMaxAgeHours(process.env.RESTORE_TEST_MAX_AGE_HOURS),
    log: (line) => {
      console.info(line);
    },
  });
  const tables = Object.entries(report.rows).sort(([a], [b]) => a.localeCompare(b));
  const total = tables.reduce((sum, [, count]) => sum + count, 0);
  console.info(
    [
      `Backup ${report.backup} (${report.backupAgeHours.toFixed(1)} hours old) restored to ${report.restorePoint} in ${String(report.seconds)} s.`,
      `Migrations: all ${String(report.migrations)} applied, same as the code.`,
      `Extensions: ${report.extensions.join(', ')}.`,
      `Rows: ${String(tables.length)} tables, ${String(total)} rows, same as the live database.`,
      ...tables.map(([table, count]) => `  ${table.padEnd(40)} ${String(count).padStart(8)}`),
      'Restore test passed.',
    ].join('\n'),
  );
} catch (error) {
  if (!(error instanceof RestoreTestError || error instanceof DockerCommandError)) throw error;
  console.error(`Restore test failed. ${error.message}`);
  process.exit(1);
}
