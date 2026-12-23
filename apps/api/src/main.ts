import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp } from './app.ts';
import { EnvError, loadEnv, type Env } from './config/env.ts';
import { createCheckReadiness } from './modules/health/application/check-readiness.ts';
import { createDatabaseProbe } from './modules/health/infrastructure/database-probe.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { onShutdown } from './shared/infrastructure/shutdown.ts';

const READINESS_TIMEOUT_MS = 2000;

const start = (env: Env) => {
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'api' });
  const database = connectDatabase(env, 'api', logger);
  const app = createApp({
    env,
    logger,
    socketAddress: (c) => getConnInfo(c).remote.address,
    checkReadiness: createCheckReadiness([createDatabaseProbe(database.db)], READINESS_TIMEOUT_MS),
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
