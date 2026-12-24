import { readMigrationFiles } from 'drizzle-orm/migrator';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { MIGRATIONS_FOLDER } from '../migrate.ts';
import {
  type DatabaseLogin,
  type ContainerInfo,
  DockerCommandError,
  docker,
  inspectContainer,
  isRunning,
  psql,
} from './docker.ts';
import {
  compareMigrations,
  compareRowCounts,
  latestBackupLabel,
  parseAppliedMigrations,
  parseRowCounts,
  RestoreTestError,
  type RowCounts,
} from './restore-checks.ts';

/** The stanza name in `infra/docker/postgres/pgbackrest.conf` and the archive command. */
const STANZA = 'uplink';
const REQUIRED_EXTENSIONS = ['pg_trgm', 'postgis'];
const PROMOTE_TIMEOUT_MS = 10 * 60_000;

const TABLES = `select schemaname, tablename from pg_tables where schemaname in ('public', 'drizzle')`;

const COUNT_ROWS = `select coalesce(json_object_agg(
  format('%I.%I', schemaname, tablename),
  (xpath('/row/n/text()', query_to_xml(
    format('select count(*) as n from %I.%I', schemaname, tablename), false, true, '')))[1]::text::bigint
), '{}') from (${TABLES}) tables;`;

// Writers are held off (share locks) while the rows are counted and the restore point is written,
// so the restored database at that point must hold exactly these rows.
const SNAPSHOT = `set lock_timeout = '10s';
begin;
do $$ declare t record; begin
  for t in ${TABLES} loop
    execute format('lock table %I.%I in share mode', t.schemaname, t.tablename);
  end loop;
end $$;
${COUNT_ROWS}
select pg_create_restore_point(:'restore_point');
commit;`;

export type RestoreReport = {
  readonly backup: string;
  readonly restorePoint: string;
  readonly seconds: number;
  readonly migrations: number;
  readonly extensions: readonly string[];
  readonly rows: RowCounts;
};

const pgbackrest = (container: string, ...args: string[]) =>
  docker(['exec', '-u', 'postgres', container, 'pgbackrest', `--stanza=${STANZA}`, ...args]);

const loginOf = ({ env }: ContainerInfo): DatabaseLogin => {
  const user = env.get('POSTGRES_USER') ?? 'postgres';
  return { user, database: env.get('POSTGRES_DB') ?? user };
};

const liveContainer = (composeFile: string) => {
  const id = docker(['compose', '-f', composeFile, 'ps', '-q', 'postgres']).trim();
  if (id === '') throw new RestoreTestError('Postgres is not running. Start it with `pnpm db:up`.');
  return inspectContainer(id);
};

/** Counts every table and writes a named restore point right after, with writers held off. */
const takeSnapshot = (live: ContainerInfo, restorePoint: string): RowCounts => {
  const output = psql(live.id, loginOf(live), SNAPSHOT, { restore_point: restorePoint });
  const counts = output.split('\n').at(0);
  if (counts === undefined) throw new RestoreTestError('The live database printed no row counts.');
  return parseRowCounts(counts);
};

/** Starts a throwaway copy of the live container that restores the backup, then promotes it. */
const startRestore = (live: ContainerInfo, name: string, backup: string, restorePoint: string) => {
  const folder = mkdtempSync(join(tmpdir(), 'uplink-restore-test-'));
  const envFile = join(folder, 'pgbackrest.env');
  const settings = [...live.env].filter(([key]) => key.startsWith('PGBACKREST_'));
  writeFileSync(envFile, settings.map(([name, value]) => `${name}=${value}\n`).join(''), {
    mode: 0o600,
  });
  const restore = [
    `pgbackrest --stanza=${STANZA} --set="$RESTORE_SET" --type=name --target="$RESTORE_TARGET"`,
    `--target-action=promote --archive-mode=off restore`,
    `&& exec postgres -c archive_mode=off -c listen_addresses=''`,
  ].join(' ');
  try {
    docker([
      ...['run', '-d', '--name', name],
      ...['--user', 'postgres', '--network', live.network, '--env-file', envFile],
      ...['-e', `RESTORE_SET=${backup}`, '-e', `RESTORE_TARGET=${restorePoint}`],
      ...['--entrypoint', '/bin/sh', live.image, '-c', restore],
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};

const askRecovery = (id: string, login: DatabaseLogin) => {
  try {
    return psql(id, login, 'select pg_is_in_recovery();');
  } catch (error) {
    // Until the restore is done there is no server to ask; keep waiting.
    if (error instanceof DockerCommandError) return null;
    throw error;
  }
};

const waitUntilPromoted = async (id: string, login: DatabaseLogin) => {
  const deadline = Date.now() + PROMOTE_TIMEOUT_MS;
  while (askRecovery(id, login) !== 'f') {
    if (!isRunning(id)) {
      const logs = docker(['logs', '--tail', '30', id]);
      throw new RestoreTestError(`The restore container stopped. Its last lines:\n${logs}`);
    }
    if (Date.now() > deadline) throw new RestoreTestError('The restore took over 10 minutes.');
    await sleep(1000);
  }
};

/** Checks the restored database against the code and the snapshot; throws on any difference. */
const checkRestored = (id: string, login: DatabaseLogin, expected: RowCounts) => {
  const journal = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER });
  const applied = parseAppliedMigrations(
    psql(id, login, 'select hash, created_at from drizzle.__drizzle_migrations order by id;'),
  );
  const extensions = psql(id, login, 'select extname from pg_extension order by 1;').split('\n');
  const rows = parseRowCounts(psql(id, login, COUNT_ROWS));
  const problems = [
    ...compareMigrations(journal, applied),
    ...REQUIRED_EXTENSIONS.filter((name) => !extensions.includes(name)).map(
      (name) => `extension ${name} is missing`,
    ),
    ...compareRowCounts(expected, rows),
  ];
  if (problems.length > 0) {
    throw new RestoreTestError(`The restored database differs:\n  - ${problems.join('\n  - ')}`);
  }
  return { migrations: journal.length, extensions: REQUIRED_EXTENSIONS, rows };
};

/**
 * Restores the latest backup, plus the WAL up to a restore point written just now, into a
 * throwaway container; checks its migrations, extensions and row counts; then removes it.
 */
export const runRestoreTest = async (
  composeFile: string,
  log: (line: string) => void,
): Promise<RestoreReport> => {
  const live = liveContainer(composeFile);
  const backup = latestBackupLabel(pgbackrest(live.id, '--output=json', 'info'), STANZA);
  const suffix = randomBytes(4).toString('hex');
  const restorePoint = `restore-test-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${suffix}`;
  log(`Latest backup ${backup}; writing restore point ${restorePoint}.`);
  const expected = takeSnapshot(live, restorePoint);
  // Closes the current WAL segment and waits until it is in the repository.
  pgbackrest(live.id, 'check');
  const started = Date.now();
  const name = `uplink-restore-test-${suffix}`;
  log(`Restoring into the throwaway container ${name}.`);
  try {
    startRestore(live, name, backup, restorePoint);
    await waitUntilPromoted(name, loginOf(live));
    const checks = checkRestored(name, loginOf(live), expected);
    return { backup, restorePoint, seconds: Math.round((Date.now() - started) / 1000), ...checks };
  } finally {
    // By name, so a container that was made but failed to start goes too. A missing one is fine.
    docker(['rm', '--force', '--volumes', name]);
    log(`Removed ${name} and its volume.`);
  }
};
