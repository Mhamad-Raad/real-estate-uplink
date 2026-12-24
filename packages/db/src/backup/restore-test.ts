import { readMigrationFiles } from 'drizzle-orm/migrator';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { MIGRATIONS_FOLDER } from '../migrate.ts';
import {
  type DatabaseLogin,
  type ContainerInfo,
  DockerCommandError,
  type DockerRun,
  docker,
  inspectContainer,
  isRunning,
  psql,
} from './docker.ts';
import {
  compareMigrations,
  compareRowCounts,
  checkBackupAge,
  latestBackup,
  parseAppliedMigrations,
  parseRowCounts,
  RestoreTestError,
  type RowCounts,
} from './restore-checks.ts';
import {
  cleanUpOnSignal,
  createRestoreContainer,
  removeRestoreContainer,
  removeStaleRestoreContainers,
  type SignalSource,
} from './restore-container.ts';

/** What the restore test touches outside itself; tests pass fakes. */
export type RestoreTestDeps = {
  readonly run: DockerRun;
  readonly signals: SignalSource;
  readonly exit: (code: number) => void;
  readonly sleep: (ms: number) => Promise<unknown>;
  readonly now: () => Date;
};

const realDeps: RestoreTestDeps = {
  run: docker,
  signals: process,
  exit: (code) => process.exit(code),
  sleep: (ms) => wait(ms),
  now: () => new Date(),
};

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
  readonly backupAgeHours: number;
  readonly restorePoint: string;
  readonly seconds: number;
  readonly migrations: number;
  readonly extensions: readonly string[];
  readonly rows: RowCounts;
};

const pgbackrest = (run: DockerRun, container: string, command: string, ...args: string[]) =>
  run(['exec', '-u', 'postgres', container, 'pgbackrest', `--stanza=${STANZA}`, ...args, command], {
    what: `docker exec pgbackrest ${command}`,
  });

const loginOf = ({ env }: ContainerInfo): DatabaseLogin => {
  const user = env.get('POSTGRES_USER') ?? 'postgres';
  return { user, database: env.get('POSTGRES_DB') ?? user };
};

const liveContainer = (run: DockerRun, composeFile: string) => {
  const id = run(['compose', '-f', composeFile, 'ps', '-q', 'postgres'], {
    what: 'docker compose ps',
  }).trim();
  if (id === '') throw new RestoreTestError('Postgres is not running. Start it with `pnpm db:up`.');
  return inspectContainer(run, id);
};

/** Counts every table and writes a named restore point right after, with writers held off. */
const takeSnapshot = (run: DockerRun, live: ContainerInfo, restorePoint: string): RowCounts => {
  const output = psql(run, live.id, loginOf(live), SNAPSHOT, { restore_point: restorePoint });
  const counts = output.split('\n').at(0);
  if (counts === undefined) throw new RestoreTestError('The live database printed no row counts.');
  return parseRowCounts(counts);
};

/** The throwaway copy of the live container: restores the backup, then promotes it. */
const restoreSpec = (live: ContainerInfo, name: string, backup: string, restorePoint: string) => ({
  name,
  image: live.image,
  network: live.network,
  // The same repository settings as the live server, keys and passphrase included.
  secretEnv: Object.fromEntries([...live.env].filter(([key]) => key.startsWith('PGBACKREST_'))),
  env: { RESTORE_SET: backup, RESTORE_TARGET: restorePoint },
  script: [
    `pgbackrest --stanza=${STANZA} --set="$RESTORE_SET" --type=name --target="$RESTORE_TARGET"`,
    `--target-action=promote --archive-mode=off restore`,
    `&& exec postgres -c archive_mode=off -c listen_addresses=''`,
  ].join(' '),
});

const askRecovery = (run: DockerRun, id: string, login: DatabaseLogin) => {
  try {
    return psql(run, id, login, 'select pg_is_in_recovery();');
  } catch (error) {
    // Until the restore is done there is no server to ask; keep waiting.
    if (error instanceof DockerCommandError) return null;
    throw error;
  }
};

const waitUntilPromoted = async (
  { run, sleep, now }: RestoreTestDeps,
  id: string,
  login: DatabaseLogin,
) => {
  const deadline = now().getTime() + PROMOTE_TIMEOUT_MS;
  while (askRecovery(run, id, login) !== 'f') {
    if (!isRunning(run, id)) {
      const logs = run(['logs', '--tail', '30', id]);
      throw new RestoreTestError(`The restore container stopped. Its last lines:\n${logs}`);
    }
    if (now().getTime() > deadline) {
      throw new RestoreTestError('The restore took over 10 minutes.');
    }
    await sleep(1000);
  }
};

/** Checks the restored database against the code and the snapshot; throws on any difference. */
const checkRestored = (run: DockerRun, id: string, login: DatabaseLogin, expected: RowCounts) => {
  const journal = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER });
  const applied = parseAppliedMigrations(
    psql(run, id, login, 'select hash, created_at from drizzle.__drizzle_migrations order by id;'),
  );
  const extensions = psql(run, id, login, 'select extname from pg_extension order by 1;').split(
    '\n',
  );
  const rows = parseRowCounts(psql(run, id, login, COUNT_ROWS));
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

export type RestoreTestOptions = {
  readonly composeFile: string;
  /** Fail when the latest backup is older than this; null for no limit. */
  readonly maxAgeHours: number | null;
  readonly log: (line: string) => void;
};

/** Finds the latest backup, writes a restore point and returns what the restore must match. */
const prepare = (
  { run, now }: RestoreTestDeps,
  live: ContainerInfo,
  { maxAgeHours, log }: RestoreTestOptions,
) => {
  const backup = latestBackup(pgbackrest(run, live.id, 'info', '--output=json'), STANZA);
  const ageHours = checkBackupAge(backup, now(), maxAgeHours);
  const suffix = randomBytes(4).toString('hex');
  const stamp = now().toISOString().replace(/\D/g, '').slice(0, 14);
  const restorePoint = `restore-test-${stamp}-${suffix}`;
  log(`Latest backup ${backup.label}, ${ageHours.toFixed(1)} hours old.`);
  log(`Writing restore point ${restorePoint}.`);
  const expected = takeSnapshot(run, live, restorePoint);
  // Closes the current WAL segment and waits until it is in the repository.
  pgbackrest(run, live.id, 'check');
  return {
    backup: backup.label,
    ageHours,
    restorePoint,
    expected,
    name: `uplink-restore-test-${suffix}`,
  };
};

/**
 * Restores the latest backup, plus the WAL up to a restore point written just now, into a
 * throwaway container; checks its migrations, extensions and row counts; then removes it, also
 * on failure, Ctrl-C or a stop signal.
 */
export const runRestoreTest = async (
  options: RestoreTestOptions,
  deps: RestoreTestDeps = realDeps,
): Promise<RestoreReport> => {
  const { log } = options;
  const { run } = deps;
  for (const id of removeStaleRestoreContainers(run, deps.now(), PROMOTE_TIMEOUT_MS)) {
    log(`Removed a restore container left by an earlier run: ${id.slice(0, 12)}.`);
  }
  const live = liveContainer(run, options.composeFile);
  const { backup, ageHours, restorePoint, expected, name } = prepare(deps, live, options);
  const started = deps.now().getTime();
  const id = createRestoreContainer(run, restoreSpec(live, name, backup, restorePoint));
  const remove = () => {
    removeRestoreContainer(run, id, log);
  };
  const stopListening = cleanUpOnSignal(deps.signals, remove, deps.exit);
  log(`Restoring into the throwaway container ${name}.`);
  try {
    run(['start', id]);
    await waitUntilPromoted(deps, id, loginOf(live));
    const checks = checkRestored(run, id, loginOf(live), expected);
    const seconds = Math.round((deps.now().getTime() - started) / 1000);
    return { backup, backupAgeHours: ageHours, restorePoint, seconds, ...checks };
  } finally {
    stopListening();
    remove();
  }
};
