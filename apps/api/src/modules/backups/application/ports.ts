import type { Locale } from '../../../shared/kernel/locale.ts';
import type { BackupFacts, WatchState } from '../domain/backup-watch.ts';

export type BackupRecords = {
  readonly read: () => Promise<BackupFacts>;
};

/** Where the watch keeps what it remembers. */
export type WatchStore = {
  /** Null until the watch has looked for the first time. */
  readonly read: () => Promise<WatchState | null>;
  /**
   * Changes the state while no other worker can. `change` cannot wait for anything, so the lock is
   * never held while an email is sent.
   */
  readonly update: <T>(
    change: (state: WatchState) => { readonly state: WatchState; readonly result: T },
  ) => Promise<T>;
};

export type AlertRecipient = {
  readonly id: string;
  readonly email: string;
  readonly locale: Locale;
};
