import { wireBackupWatch } from './backup-wiring.ts';
import { EnvError, loadEnv, type Env } from './config/env.ts';
import { pruneStaffAuth } from './modules/auth/infrastructure/prune-staff-auth.ts';
import { recomputeUsdPrices } from './modules/listings/infrastructure/recompute-usd-prices.ts';
import {
  createJobQueue,
  createReportDeadPurges,
  ensureMediaQueues,
  workMediaQueues,
} from './modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createBackground } from './shared/infrastructure/background.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import type { Executor } from './shared/infrastructure/drizzle-transactions.ts';
import { createJobLoop, type Job } from './shared/infrastructure/job-loop.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { pruneIdempotencyKeys } from './shared/infrastructure/postgres-idempotency-store.ts';
import { pruneRateLimits } from './shared/infrastructure/postgres-rate-limit-store.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';
import { createSmtpMailer } from './shared/infrastructure/smtp-mailer.ts';
import { systemClock } from './shared/kernel/clock.ts';
import type { Logger } from './shared/kernel/logger.ts';
import { wireFileWorker } from './media-wiring.ts';

const TICK_MS = 60_000;
// A job still running when the process stops is tried again once it expires (PLAN §5).
const QUEUE_STOP_MS = 8000;

const usdPricesJob = (db: Executor, logger: Logger): Job => ({
  id: 'listings.recomputeUsdPrices',
  run: async () => {
    const houses = await recomputeUsdPrices(db);
    if (houses > 0) logger.info({ houses }, 'US prices follow the exchange rate');
  },
});

const start = async (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'worker' });
  const database = connectDatabase(env, 'worker', logger);
  const { db } = database;
  const mailer = createSmtpMailer({ url: env.SMTP_URL, from: env.MAIL_FROM });
  const background = createBackground(logger);
  const boss = createJobQueue({ url: env.DATABASE_URL, service: 'worker', logger });
  await boss.start();
  await ensureMediaQueues(boss);
  const files = wireFileWorker({ db, env, boss, background, clock: systemClock, logger });
  await workMediaQueues(boss, files, logger);
  // The job queue runs the feature jobs; the loop keeps the clean-ups and the US prices.
  const jobs: Job[] = [
    usdPricesJob(db, logger),
    { id: 'rateLimits.prune', run: () => pruneRateLimits(db, systemClock.now()) },
    { id: 'idempotencyKeys.prune', run: () => pruneIdempotencyKeys(db, systemClock.now()) },
    { id: 'staffAuth.prune', run: () => pruneStaffAuth(db, systemClock.now()) },
    {
      id: 'media.pruneAbandonedUploads',
      run: async () => {
        await files.pruneAbandonedUploads();
      },
    },
    {
      id: 'tours.expireImports',
      run: async () => {
        await files.expireTourImports();
      },
    },
    { id: 'media.reportDeadPurges', run: createReportDeadPurges(boss, logger) },
  ];
  // Only servers take nightly backups; a developer's own database has none to watch.
  if (env.NODE_ENV === 'production') {
    const watch = wireBackupWatch({ db, env, mailer, clock: systemClock, logger });
    jobs.push({ id: 'backups.watch', run: watch });
  }
  const loop = createJobLoop({ logger, tickMs: TICK_MS, jobs });
  loop.start();
  logger.info({ jobs: jobs.length }, 'worker started');
  onShutdown(logger, async () => {
    await loop.stop();
    await boss.stop({ graceful: true, timeout: QUEUE_STOP_MS });
    await background.drain();
    mailer.close();
    await database.close();
  });
};

try {
  await start(loadEnv(process.env));
} catch (error) {
  if (!(error instanceof EnvError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
