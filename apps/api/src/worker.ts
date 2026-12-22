import { EnvError, loadEnv, type Env } from './config/env.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { createJobLoop } from './shared/infrastructure/job-loop.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';

const TICK_MS = 60_000;

const start = (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'worker' });
  const database = connectDatabase(env, 'worker', logger);
  // Jobs arrive with the features that need them (pg-boss queue in a later step).
  const loop = createJobLoop({ logger, tickMs: TICK_MS, jobs: [] });
  loop.start();
  logger.info({ jobs: 0 }, 'worker started');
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
