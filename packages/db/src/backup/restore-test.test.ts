import { readMigrationFiles } from 'drizzle-orm/migrator';
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { MIGRATIONS_FOLDER } from '../migrate.ts';
import { DockerCommandError, type DockerOptions } from './docker.ts';
import { RestoreTestError } from './restore-checks.ts';
import { type RestoreTestDeps, runRestoreTest } from './restore-test.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
const RESTORE_ID = 'restore-id';

const journal = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER });

const info = JSON.stringify([
  {
    name: 'uplink',
    backup: [
      { label: '20261224-110000F', timestamp: { start: 0, stop: NOW.getTime() / 1000 - 3600 } },
    ],
  },
]);

/** Answers psql by what the SQL asks for. */
const answerPsql = (sql: string, restored: string) => {
  if (sql.includes('pg_create_restore_point')) return '{"public.areas": 2}\n0/16B3F00';
  if (sql.includes('pg_is_in_recovery')) return 'f';
  if (sql.includes('__drizzle_migrations')) {
    return journal
      .map((migration) => `${migration.hash}|${String(migration.folderMillis)}`)
      .join('\n');
  }
  if (sql.includes('pg_extension')) return 'pg_trgm\npostgis';
  return restored;
};

type Script = {
  readonly restoredCounts?: string;
  readonly fail?: (args: readonly string[]) => Error | undefined;
};

/** A docker that plays a live stack, a backup and a restore that works. */
const fakeDocker = ({ restoredCounts = '{"public.areas": 2}', fail }: Script = {}) => {
  const calls: (readonly string[])[] = [];
  const run = (args: readonly string[], options?: DockerOptions) => {
    calls.push(args);
    const error = fail?.(args);
    if (error !== undefined) throw error;
    const [command] = args;
    if (command === 'compose') return 'live\n';
    if (command === 'create') return `${RESTORE_ID}\n`;
    if (command === 'inspect') {
      const format = args[2] ?? '';
      if (format.includes('Config.Env')) {
        return JSON.stringify([
          'POSTGRES_USER=uplink',
          'POSTGRES_DB=uplink',
          'PGBACKREST_REPO1_CIPHER_PASS=x',
        ]);
      }
      if (format.includes('Networks')) return 'uplink-local_default ';
      if (format.includes('.Image')) return 'sha256:image';
      return 'true';
    }
    if (command === 'exec' && args.includes('pgbackrest')) return args.includes('info') ? info : '';
    if (command === 'exec') return answerPsql(options?.input ?? '', restoredCounts);
    return '';
  };
  return { run, calls };
};

const depsWith = (run: RestoreTestDeps['run'], overrides: Partial<RestoreTestDeps> = {}) => ({
  run,
  signals: new EventEmitter(),
  exit: vi.fn(),
  sleep: () => Promise.resolve(),
  now: () => NOW,
  ...overrides,
});

const options = (log = vi.fn()) => ({ composeFile: 'compose.yml', maxAgeHours: 26, log });

const indexOf = (calls: readonly (readonly string[])[], ...wanted: string[]) =>
  calls.findIndex((args) => wanted.every((part, index) => args[index] === part));

describe('runRestoreTest', () => {
  it('restores, checks and then removes the container it made', async () => {
    const docker = fakeDocker();
    const report = await runRestoreTest(options(), depsWith(docker.run));
    expect(report).toMatchObject({ backup: '20261224-110000F', backupAgeHours: 1 });
    expect(report.rows).toEqual({ 'public.areas': 2 });
    const create = indexOf(docker.calls, 'create');
    const start = indexOf(docker.calls, 'start', RESTORE_ID);
    const remove = indexOf(docker.calls, 'rm', '--force', '--volumes', RESTORE_ID);
    expect(create).toBeGreaterThan(-1);
    expect(start).toBeGreaterThan(create);
    expect(remove).toBe(docker.calls.length - 1);
  });

  it('removes the container when it fails to start, and reports why', async () => {
    const docker = fakeDocker({
      fail: (args) =>
        args[0] === 'start' ? new DockerCommandError('docker start', 'no') : undefined,
    });
    await expect(runRestoreTest(options(), depsWith(docker.run))).rejects.toThrow(
      'docker start failed',
    );
    expect(indexOf(docker.calls, 'rm', '--force', '--volumes', RESTORE_ID)).toBeGreaterThan(-1);
  });

  it('keeps the real error when the removal fails too', async () => {
    const docker = fakeDocker({
      restoredCounts: '{"public.areas": 1}',
      fail: (args) =>
        args[0] === 'rm' && args.includes(RESTORE_ID)
          ? new DockerCommandError('docker rm', 'gone')
          : undefined,
    });
    const log = vi.fn();
    const result = runRestoreTest(options(log), depsWith(docker.run));
    await expect(result).rejects.toThrow(RestoreTestError);
    await expect(result).rejects.toThrow('public.areas: 2 rows expected, 1 restored');
    expect(log).toHaveBeenCalledWith(expect.stringContaining(`docker rm -f -v ${RESTORE_ID}`));
  });

  it('removes the container and exits on Ctrl-C while the restore runs', async () => {
    const signals = new EventEmitter();
    const exit = vi.fn((code: number) => {
      throw new Error(`exit ${String(code)}`);
    });
    const docker = fakeDocker();
    // The restored server never finishes recovery, so the test waits until the signal.
    const run = (args: readonly string[], opts?: DockerOptions) =>
      opts?.input?.includes('pg_is_in_recovery') === true ? 't' : docker.run(args, opts);
    const sleep = () => {
      signals.emit('SIGINT');
      return Promise.resolve();
    };
    const deps = depsWith(run, { signals, exit, sleep });
    await expect(runRestoreTest(options(), deps)).rejects.toThrow('exit 130');
    expect(exit).toHaveBeenCalledWith(130);
    expect(indexOf(docker.calls, 'rm', '--force', '--volumes', RESTORE_ID)).toBeGreaterThan(-1);
    expect(signals.listenerCount('SIGINT') + signals.listenerCount('SIGTERM')).toBe(0);
  });

  it('refuses a backup older than the limit before making anything', async () => {
    const docker = fakeDocker();
    await expect(
      runRestoreTest({ ...options(), maxAgeHours: 0.5 }, depsWith(docker.run)),
    ).rejects.toThrow('the nightly backup did not run');
    expect(indexOf(docker.calls, 'create')).toBe(-1);
  });
});
