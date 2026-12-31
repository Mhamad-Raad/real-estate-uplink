import type { Clock } from '../../../shared/kernel/clock.ts';
import { describeError, type ErrorDescription } from '../../../shared/kernel/describe-error.ts';
import { withTimeout } from '../../../shared/kernel/with-timeout.ts';
import { type BackupProblem, isAllWell } from '../domain/backup-watch.ts';
import type { WatchStore } from './ports.ts';

export type BackupHealth =
  | { readonly ok: true }
  | {
      readonly ok: false;
      /** Empty when the watch itself has gone quiet. For the log only. */
      readonly problems: readonly BackupProblem[];
      readonly error?: ErrorDescription;
    };

export type GetBackupHealth = () => Promise<BackupHealth>;

export type BackupHealthOptions = {
  readonly store: Pick<WatchStore, 'read'>;
  readonly clock: Clock;
  readonly timeoutMs: number;
  /** How long one answer serves everyone who asks. */
  readonly keepMs: number;
};

/**
 * What the watch last wrote down. Anyone may ask, so the database is asked once per `keepMs` at
 * most, and callers who come meanwhile share that answer. Never throws: no answer is a problem.
 */
export const createGetBackupHealth = (options: BackupHealthOptions): GetBackupHealth => {
  const { store, clock, timeoutMs, keepMs } = options;
  let kept: { readonly at: number; readonly answer: Promise<BackupHealth> } | undefined;

  const ask = async (): Promise<BackupHealth> => {
    try {
      const state = await withTimeout(store.read, timeoutMs);
      if (state !== null && isAllWell(state, clock.now())) return { ok: true };
      return { ok: false, problems: [...(state?.open.keys() ?? [])] };
    } catch (error) {
      return { ok: false, problems: [], error: describeError(error) };
    }
  };

  return () => {
    const now = clock.now().getTime();
    const age = kept === undefined ? keepMs : now - kept.at;
    // Below zero the clock was put back.
    if (kept === undefined || age >= keepMs || age < 0) kept = { at: now, answer: ask() };
    return kept.answer;
  };
};
