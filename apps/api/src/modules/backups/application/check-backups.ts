import type { Clock } from '../../../shared/kernel/clock.ts';
import { backupProblems, type BackupProblem } from '../domain/backup-health.ts';
import type { BackupRecords } from './ports.ts';

export type BackupStatus = {
  readonly problems: readonly BackupProblem[];
  readonly lastGoodAt: Date | null;
};

export type CheckBackups = () => Promise<BackupStatus>;

export const createCheckBackups =
  (records: BackupRecords, clock: Clock): CheckBackups =>
  async () => {
    const facts = await records.read();
    return { problems: backupProblems(facts, clock.now()), lastGoodAt: facts.lastGoodAt };
  };
