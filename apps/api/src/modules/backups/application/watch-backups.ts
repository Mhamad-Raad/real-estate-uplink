import type { Clock } from '../../../shared/kernel/clock.ts';
import { describeError } from '../../../shared/kernel/describe-error.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { Mailer, MailMessage } from '../../../shared/kernel/mailer.ts';
import type { BackupProblem } from '../domain/backup-health.ts';
import { problemEmail, recoveredEmail } from './backup-emails.ts';
import type { CheckBackups } from './check-backups.ts';
import type { AlertRecipient } from './ports.ts';

export type WatchBackupsDependencies = {
  readonly checkBackups: CheckBackups;
  readonly recipients: () => Promise<readonly AlertRecipient[]>;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly server: string;
};

const REPEAT_MS = 24 * 3_600_000;

type Told = { readonly problems: readonly BackupProblem[]; readonly at: Date };

const needsEmail = (told: Told | undefined, problems: readonly BackupProblem[], now: Date) =>
  told === undefined ||
  problems.some((problem) => !told.problems.includes(problem)) ||
  now.getTime() - told.at.getTime() >= REPEAT_MS;

/**
 * Run by the worker every minute. Each recipient hears about a problem once, again when another
 * one joins it, once a day while it lasts, and when it is over. An email that failed is sent on
 * the next round. What was told is kept in memory: after a restart they hear once more.
 */
export const createWatchBackups = (deps: WatchBackupsDependencies) => {
  const told = new Map<string, Told>();

  const send = async (message: MailMessage) => {
    try {
      await deps.mailer.send(message);
      return true;
    } catch (error) {
      deps.logger.error({ error: describeError(error) }, 'backup alert email failed');
      return false;
    }
  };

  const sayRecovered = async () => {
    if (told.size === 0) return;
    const recipients = await deps.recipients();
    for (const email of told.keys()) {
      const recipient = recipients.find((candidate) => candidate.email === email);
      const isDone =
        recipient === undefined || (await send(recoveredEmail(recipient, deps.server)));
      if (isDone) told.delete(email);
    }
  };

  return async () => {
    const status = await deps.checkBackups();
    const { problems } = status;
    if (problems.length === 0) {
      await sayRecovered();
      return;
    }
    const recipients = await deps.recipients();
    if (recipients.length === 0) throw new Error('Backup problem, and no active owner to tell');
    const now = deps.clock.now();
    const due = recipients.filter(({ email }) => needsEmail(told.get(email), problems, now));
    if (due.length > 0) deps.logger.error({ problems }, 'backup problem');
    for (const recipient of due) {
      if (await send(problemEmail(status, recipient, deps.server))) {
        told.set(recipient.email, { problems, at: now });
      }
    }
    if (told.size === 0) throw new Error('No backup alert could be sent');
  };
};
