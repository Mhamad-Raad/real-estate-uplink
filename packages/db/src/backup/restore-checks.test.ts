import { describe, expect, it } from 'vitest';
import {
  compareMigrations,
  compareRowCounts,
  checkBackupAge,
  latestBackup,
  parseMaxAgeHours,
  parseAppliedMigrations,
  parseRowCounts,
  RestoreTestError,
} from './restore-checks.ts';

describe('parseRowCounts', () => {
  it('reads table counts', () => {
    expect(parseRowCounts('{"public.areas": 17, "drizzle.__drizzle_migrations": 5}')).toEqual({
      'public.areas': 17,
      'drizzle.__drizzle_migrations': 5,
    });
  });

  it('reads an empty database', () => {
    expect(parseRowCounts('{}')).toEqual({});
  });

  it.each(['[]', 'null', '{"public.areas": -1}', '{"public.areas": 1.5}', '{"a": "3"}'])(
    'refuses %s',
    (json) => {
      expect(() => parseRowCounts(json)).toThrow(RestoreTestError);
    },
  );
});

describe('compareRowCounts', () => {
  it('finds nothing when every table matches', () => {
    expect(
      compareRowCounts({ 'public.a': 1, 'public.b': 0 }, { 'public.b': 0, 'public.a': 1 }),
    ).toEqual([]);
  });

  it('names a different count, a missing table and an extra one', () => {
    expect(
      compareRowCounts({ 'public.a': 2, 'public.b': 1 }, { 'public.a': 1, 'public.c': 0 }),
    ).toEqual([
      'public.a: 2 rows expected, 1 restored',
      'public.b: missing from the restored database',
      'public.c: only in the restored database',
    ]);
  });
});

describe('parseAppliedMigrations', () => {
  it('reads psql rows and skips blank lines', () => {
    expect(parseAppliedMigrations('abc|1797958555337\n\ndef|1798020144411\n')).toEqual([
      { hash: 'abc', createdAt: 1_797_958_555_337 },
      { hash: 'def', createdAt: 1_798_020_144_411 },
    ]);
  });

  it('reads no rows', () => {
    expect(parseAppliedMigrations('')).toEqual([]);
  });

  it.each(['abc', '|1', 'abc|soon', 'abc|1|2'])('refuses %s', (line) => {
    expect(() => parseAppliedMigrations(line)).toThrow(RestoreTestError);
  });
});

describe('compareMigrations', () => {
  const code = [
    { hash: 'a', folderMillis: 1 },
    { hash: 'b', folderMillis: 2 },
  ];

  it('finds nothing when every migration is applied as in the code', () => {
    expect(
      compareMigrations(code, [
        { hash: 'a', createdAt: 1 },
        { hash: 'b', createdAt: 2 },
      ]),
    ).toEqual([]);
  });

  it('names a missing, a changed and an unknown migration', () => {
    expect(
      compareMigrations(code, [
        { hash: 'changed', createdAt: 1 },
        { hash: 'c', createdAt: 3 },
      ]),
    ).toEqual([
      'migration from 1 differs from the code',
      'migration from 2 is not applied',
      'migration from 3 is not in the code',
    ]);
  });
});

describe('latestBackup', () => {
  const info = (backup: unknown) => JSON.stringify([{ name: 'uplink', backup }]);
  const backup = (label: unknown, stop: unknown = 1_798_074_000) => ({
    label,
    timestamp: { start: 1_798_073_990, stop },
  });

  it('takes the newest backup of the stanza, with its finish time', () => {
    expect(
      latestBackup(info([backup('20261224-010000F'), backup('20261225-010000F')]), 'uplink'),
    ).toEqual({ label: '20261225-010000F', stoppedAt: new Date(1_798_074_000_000) });
  });

  it.each([
    ['no backups', info([])],
    ['another stanza only', JSON.stringify([{ name: 'other', backup: [backup('x')] }])],
    ['an odd shape', '{"backup": []}'],
    ['a label that is not text', info([backup(3)])],
  ])('says to back up first when there are %s', (_case, json) => {
    expect(() => latestBackup(json, 'uplink')).toThrow('Run `pnpm db:backup` first.');
  });

  it('refuses a backup with no finish time', () => {
    expect(() => latestBackup(info([backup('20261224-010000F', '1')]), 'uplink')).toThrow(
      'has no finish time',
    );
  });
});

describe('parseMaxAgeHours', () => {
  it('has no limit when unset or empty', () => {
    expect(parseMaxAgeHours(undefined)).toBeNull();
    expect(parseMaxAgeHours('')).toBeNull();
  });

  it('reads hours', () => {
    expect(parseMaxAgeHours('26')).toBe(26);
    expect(parseMaxAgeHours('0.5')).toBe(0.5);
  });

  it.each(['0', '-1', 'soon', 'Infinity'])('refuses %s', (value) => {
    expect(() => parseMaxAgeHours(value)).toThrow(RestoreTestError);
  });
});

describe('checkBackupAge', () => {
  const backup = { label: '20261224-010000F', stoppedAt: new Date('2026-12-24T01:00:00Z') };

  it('gives the age in hours', () => {
    expect(checkBackupAge(backup, new Date('2026-12-24T13:30:00Z'), null)).toBe(12.5);
  });

  it('accepts a backup up to the limit', () => {
    expect(checkBackupAge(backup, new Date('2026-12-25T03:00:00Z'), 26)).toBe(26);
  });

  it('refuses one past the limit', () => {
    expect(() => checkBackupAge(backup, new Date('2026-12-25T03:01:00Z'), 26)).toThrow(
      'the nightly backup did not run',
    );
  });
});
