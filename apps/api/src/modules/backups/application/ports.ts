import type { Locale } from '../../../shared/kernel/locale.ts';
import type { BackupFacts } from '../domain/backup-health.ts';

export type BackupRecords = {
  readonly read: () => Promise<BackupFacts>;
};

export type AlertRecipient = { readonly email: string; readonly locale: Locale };
