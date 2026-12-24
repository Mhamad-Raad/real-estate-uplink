import { describe, expect, it } from 'vitest';
import {
  compareMigrations,
  compareRowCounts,
  latestBackupLabel,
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

describe('latestBackupLabel', () => {
  const info = (backup: unknown) => JSON.stringify([{ name: 'uplink', backup }]);

  it('takes the newest backup of the stanza', () => {
    expect(
      latestBackupLabel(
        info([{ label: '20261224-010000F' }, { label: '20261225-010000F' }]),
        'uplink',
      ),
    ).toBe('20261225-010000F');
  });

  it.each([
    ['no backups', info([])],
    ['another stanza only', JSON.stringify([{ name: 'other', backup: [{ label: 'x' }] }])],
    ['an odd shape', '{"backup": []}'],
    ['a label that is not text', info([{ label: 3 }])],
  ])('says to back up first when there are %s', (_case, json) => {
    expect(() => latestBackupLabel(json, 'uplink')).toThrow('Run `pnpm db:backup` first.');
  });
});
