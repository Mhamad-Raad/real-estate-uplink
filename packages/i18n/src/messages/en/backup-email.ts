import type { LocaleMessages } from '../locale-messages.ts';
import type { backupEmail as source } from '../ckb/backup-email.ts';

export const backupEmail = {
  backupEmail: {
    problem: {
      subject: 'Backup problem on Uplink',
      next: 'Please send this email to whoever looks after the server. We will remind you once a day until it is fixed.',
    },
    recovered: {
      subject: 'Backups on Uplink work again',
      body: "The backup problem is solved. You don't need to do anything.",
    },
    problems: {
      failed: 'The last backup failed.',
      late: 'There has been no good backup for more than 26 hours.',
      changesNotSaved:
        'Some new changes in the database did not reach the backup storage. Only the next good full backup solves this.',
    },
    lastGood: 'Last good backup: {{time}}',
    neverGood: 'No good backup yet.',
    server: 'Server: {{server}}',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
