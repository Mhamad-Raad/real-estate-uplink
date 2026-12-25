import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp, createUseCases } from './app.ts';
import { EnvError, loadEnv, type Env } from './config/env.ts';
import { createCheckReadiness } from './modules/health/application/check-readiness.ts';
import { createDatabaseProbe } from './modules/health/infrastructure/database-probe.ts';
import { createResolveActor } from './modules/auth/interface/http/session-middleware.ts';
import { createBackground } from './shared/infrastructure/background.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';
import { createSmtpMailer } from './shared/infrastructure/smtp-mailer.ts';
import { systemClock } from './shared/kernel/clock.ts';
import { wireAuth } from './wiring.ts';

const READINESS_TIMEOUT_MS = 2000;

const start = (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'api' });
  const database = connectDatabase(env, 'api', logger);
  const mailer = createSmtpMailer({ url: env.SMTP_URL, from: env.MAIL_FROM });
  const background = createBackground(logger);
  const auth = wireAuth({ db: database.db, env, logger, mailer, background, clock: systemClock });
  const app = createApp({
    env,
    logger,
    socketAddress: (c) => getConnInfo(c).remote.address,
    checkReadiness: createCheckReadiness([createDatabaseProbe(database.db)], READINESS_TIMEOUT_MS),
    useCases: createUseCases(database.db, systemClock),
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
    mailer.close();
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
