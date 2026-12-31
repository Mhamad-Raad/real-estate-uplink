import type { Database } from '@uplink/db';
import type { Env } from './config/env.ts';
import { createDrizzleStaffRepository } from './modules/auth/infrastructure/drizzle-staff-repository.ts';
import { createWatchBackups } from './modules/backups/application/watch-backups.ts';
import { createDrizzleBackupRecords } from './modules/backups/infrastructure/drizzle-backup-records.ts';
import { createDrizzleWatchStore } from './modules/backups/infrastructure/drizzle-watch-store.ts';
import type { Clock } from './shared/kernel/clock.ts';
import type { Logger } from './shared/kernel/logger.ts';
import type { Mailer } from './shared/kernel/mailer.ts';

export type BackupWiringOptions = {
  readonly db: Database;
  readonly env: Pick<Env, 'DASHBOARD_ORIGIN'>;
  readonly mailer: Mailer;
  readonly clock: Clock;
  readonly logger: Logger;
};

/** The worker's watch on the backups: it writes to every active owner, each in their language. */
export const wireBackupWatch = ({ db, env, mailer, clock, logger }: BackupWiringOptions) =>
  createWatchBackups({
    records: createDrizzleBackupRecords(db),
    store: createDrizzleWatchStore(db),
    recipients: () => createDrizzleStaffRepository(() => db).listActiveOwners(),
    mailer,
    clock,
    logger,
    server: new URL(env.DASHBOARD_ORIGIN).host,
  });
