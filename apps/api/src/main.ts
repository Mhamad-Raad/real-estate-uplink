import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp, createUseCases } from './app.ts';
import { EnvError, loadEnv, type Env } from './config/env.ts';
import { createCheckReadiness } from './modules/health/application/check-readiness.ts';
import { createDatabaseProbe } from './modules/health/infrastructure/database-probe.ts';
import { createResolveActor } from './modules/auth/interface/http/session-middleware.ts';
import {
  createJobQueue,
  ensureMediaQueues,
} from './modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createBackground } from './shared/infrastructure/background.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';
import { createSmtpMailer } from './shared/infrastructure/smtp-mailer.ts';
import { systemClock } from './shared/kernel/clock.ts';
import { wireMedia } from './media-wiring.ts';
import { wireAuth } from './wiring.ts';

const READINESS_TIMEOUT_MS = 2000;

const QUEUE_STOP_MS = 5000;

const start = async (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'api' });
  const database = connectDatabase(env, 'api', logger);
  const mailer = createSmtpMailer({ url: env.SMTP_URL, from: env.MAIL_FROM });
  const background = createBackground(logger);
  const auth = wireAuth({ db: database.db, env, logger, mailer, background, clock: systemClock });
  // The API only sends jobs, inside its own transactions; the worker runs them.
  const boss = createJobQueue({ url: env.DATABASE_URL, service: 'api', logger });
  await boss.start();
  await ensureMediaQueues(boss);
  const media = wireMedia({ db: database.db, env, boss, background, clock: systemClock });
  const app = createApp({
    env,
    logger,
    socketAddress: (c) => getConnInfo(c).remote.address,
    checkReadiness: createCheckReadiness([createDatabaseProbe(database.db)], READINESS_TIMEOUT_MS),
    useCases: createUseCases(database.db, systemClock, media),
    auth: auth.useCases,
    rateLimiter: auth.limiter,
    resolveActor: createResolveActor(auth.useCases),
  });
  const server = serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
    logger.info({ port: info.port }, 'api listening');
  });
  onShutdown(logger, async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
    await background.drain();
    await boss.stop({ graceful: true, timeout: QUEUE_STOP_MS });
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
