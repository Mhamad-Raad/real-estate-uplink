import type { Clock } from '../../../shared/kernel/clock.ts';
import { describeError } from '../../../shared/kernel/describe-error.ts';
import type { Logger } from '../../../shared/kernel/logger.ts';
import type { Mailer, MailMessage } from '../../../shared/kernel/mailer.ts';
import { planAlerts, settleAlert } from '../domain/alert-plan.ts';
import { observeBackups, withoutFuture } from '../domain/backup-watch.ts';
import { problemEmail, recoveredEmail } from './backup-emails.ts';
import type { AlertRecipient, BackupRecords, WatchStore } from './ports.ts';

export type WatchBackupsDependencies = {
  readonly records: BackupRecords;
  readonly store: WatchStore;
  readonly recipients: () => Promise<readonly AlertRecipient[]>;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly logger: Logger;
  /** The dashboard's host, so staging and production are told apart. */
  readonly server: string;
};

/**
 * Run by the worker every minute. Each owner hears about a problem once, again when another one
 * joins it, once a day while it lasts, and when it is over. What it knows is in the database, so
 * a restart forgets nothing, and with two workers each email is still sent once.
 */
export const createWatchBackups = (deps: WatchBackupsDependencies) => {
  const { records, store, clock, logger, server } = deps;

  const send = async (message: MailMessage) => {
    try {
      await deps.mailer.send(message);
      return true;
    } catch (error) {
      logger.error({ error: describeError(error) }, 'backup alert email failed');
      return false;
    }
  };

  return async () => {
    // The moment comes first: what is read after it is at least that new.
    const now = clock.now();
    const facts = withoutFuture(await records.read(), now);
    const recipients = await deps.recipients();
    const ids = recipients.map(({ id }) => id);
    const { open, alerts } = await store.update((before) => {
      const seen = observeBackups(before, facts, now);
      const plan = planAlerts(seen, ids, now);
      return { state: plan.state, result: { open: seen.open, alerts: plan.alerts } };
    });
    for (const { to, kind } of alerts) {
      const recipient = recipients.find(({ id }) => id === to);
      if (recipient === undefined) continue;
      const message =
        kind === 'recovered'
          ? recoveredEmail(recipient, server)
          : problemEmail(open, facts.lastGood?.finishedAt ?? null, recipient, server);
      if (!(await send(message))) continue;
      await store.update((state) => ({ state: settleAlert(state, to, open, now), result: null }));
    }
    if (open.size > 0 && recipients.length === 0) {
      throw new Error('Backup problem, and no active owner to tell');
    }
  };
};
