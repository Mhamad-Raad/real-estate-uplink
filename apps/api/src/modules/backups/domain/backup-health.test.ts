import { describe, expect, it } from 'vitest';
import { backupProblems, type BackupFacts } from './backup-health.ts';

const now = new Date('2026-12-30T12:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
const healthy: BackupFacts = {
  lastGoodAt: ago(11),
  lastFailedAt: null,
  wal: { isOn: true, lastArchivedAt: ago(0.01), lastFailedAt: null },
};
const problems = (facts: Partial<BackupFacts>) => backupProblems({ ...healthy, ...facts }, now);

describe('backupProblems', () => {
  it('finds nothing wrong after a good night', () => {
    expect(problems({})).toEqual([]);
  });

  it('reports a backup that never ran', () => {
    expect(problems({ lastGoodAt: null })).toEqual(['late']);
  });

  it('reports no good backup for more than 26 hours', () => {
    expect(problems({ lastGoodAt: ago(26) })).toEqual([]);
    expect(problems({ lastGoodAt: ago(26.01) })).toEqual(['late']);
  });

  it('reports a failed run at once, until a later one succeeds', () => {
    expect(problems({ lastGoodAt: ago(24), lastFailedAt: ago(0.1) })).toEqual(['failed']);
    expect(problems({ lastGoodAt: ago(1), lastFailedAt: ago(2) })).toEqual([]);
  });

  it('reports a failed run and a late one together', () => {
    expect(problems({ lastGoodAt: null, lastFailedAt: ago(1) })).toEqual(['failed', 'late']);
  });

  it('reports the change log when its newest attempt failed and none arrived for 5 minutes', () => {
    const wal = (lastArchivedAt: Date | null, lastFailedAt: Date | null) =>
      problems({ wal: { isOn: true, lastArchivedAt, lastFailedAt } });
    expect(wal(ago(1), ago(0.01))).toEqual(['changesNotSaved']);
    expect(wal(null, ago(0.01))).toEqual(['changesNotSaved']);
    // One failed try that Postgres repeats a minute later loses nothing.
    expect(wal(ago(0.05), ago(0.01))).toEqual([]);
    expect(wal(ago(1), ago(2))).toEqual([]);
    // A quiet server sends nothing.
    expect(wal(ago(5), null)).toEqual([]);
    expect(wal(null, null)).toEqual([]);
  });

  it('reports the change log when it is turned off', () => {
    const wal = { isOn: false, lastArchivedAt: null, lastFailedAt: null };
    expect(problems({ wal })).toEqual(['changesNotSaved']);
  });
});
