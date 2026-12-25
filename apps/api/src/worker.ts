import { EnvError, loadEnv, type Env } from './config/env.ts';
import { pruneStaffAuth } from './modules/auth/infrastructure/prune-staff-auth.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createJobLoop, type Job } from './shared/infrastructure/job-loop.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { pruneIdempotencyKeys } from './shared/infrastructure/postgres-idempotency-store.ts';
import { pruneRateLimits } from './shared/infrastructure/postgres-rate-limit-store.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';
import { systemClock } from './shared/kernel/clock.ts';

const TICK_MS = 60_000;

const start = (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'worker' });
  const database = connectDatabase(env, 'worker', logger);
  const { db } = database;
  // Feature jobs (media from Iteration 3, then scores) come with the job queue (PLAN §5).
  const jobs: Job[] = [
    { id: 'rateLimits.prune', run: () => pruneRateLimits(db, systemClock.now()) },
    { id: 'idempotencyKeys.prune', run: () => pruneIdempotencyKeys(db, systemClock.now()) },
    { id: 'staffAuth.prune', run: () => pruneStaffAuth(db, systemClock.now()) },
  ];
  const loop = createJobLoop({ logger, tickMs: TICK_MS, jobs });
  loop.start();
  logger.info({ jobs: jobs.length }, 'worker started');
  onShutdown(logger, async () => {
    await loop.stop();
    await database.close();
  });
};

try {
  start(loadEnv(process.env));
} catch (error) {
  if (!(error instanceof EnvError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
