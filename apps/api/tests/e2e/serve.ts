import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { startTestDatabase } from '@uplink/db/testing';
import { randomBytes } from 'node:crypto';
import { appendFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createApp, createUseCases } from '../../src/app.ts';
import { createResolveActor } from '../../src/modules/auth/interface/http/session-middleware.ts';
import { createBackground } from '../../src/shared/infrastructure/background.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { createLogger } from '../../src/shared/infrastructure/logger.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import type { Mailer } from '../../src/shared/kernel/mailer.ts';
import { inMemoryMedia } from '../support/media-use-cases.ts';
import { wireAuth } from '../../src/wiring.ts';

// The real API on a throwaway database, for the dashboard's end-to-end run against it
// (apps/dashboard/playwright.api.config.ts). One owner is invited; each email is written as a line
// of JSON to the mail file, so the test can open the link in it.
//   node tests/e2e/serve.ts --port 3271 --dashboard http://localhost:3270 --mail mail.jsonl

const { values } = parseArgs({
  options: {
    port: { type: 'string' },
    dashboard: { type: 'string' },
    mail: { type: 'string' },
    owner: { type: 'string', default: 'e2e.owner@example.com' },
  },
  strict: true,
});
const { port, dashboard, mail, owner } = values;
if (port === undefined || dashboard === undefined || mail === undefined) {
  throw new Error('Usage: serve.ts --port <port> --dashboard <origin> --mail <file>');
}

const logger = createLogger({ level: 'warn', service: 'api' });
const env = {
  NODE_ENV: 'test' as const,
  CORS_ORIGINS: [],
  // The dashboard passes on the address its own server saw.
  TRUST_PROXY: 1,
  DASHBOARD_ORIGIN: dashboard,
  // New for each run: the database is thrown away with it.
  AUTH_SECRET: randomBytes(48).toString('base64'),
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
  RATE_LIMIT_APP_CONFIG_PER_MINUTE: 1200,
  RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE: 600,
};
// Sign-in runs with the production cookies (`__Host-`, Secure), as on staging: browsers accept
// Secure cookies from http://localhost, so the run checks the real names, paths and prefixes.
const authEnv = { ...env, NODE_ENV: 'production' as const };
const mailer: Mailer = {
  send: (message) => {
    appendFileSync(mail, `${JSON.stringify(message)}\n`);
    return Promise.resolve();
  },
};

writeFileSync(mail, '');
const database = await startTestDatabase();
const background = createBackground(logger);

const inviteOwner = async () => {
  const asOwner = connectDatabase(
    { DATABASE_URL: database.ownerUrl, DATABASE_POOL_MAX: 1 },
    'api',
    logger,
  );
  try {
    const auth = wireAuth({
      db: asOwner.db,
      env: authEnv,
      logger,
      mailer,
      background,
      clock: systemClock,
    });
    await auth.owner.sendInvite(
      await auth.owner.bootstrapOwner({ name: 'E2E Owner', email: owner }),
    );
    await background.drain();
  } finally {
    await asOwner.close();
  }
};

await inviteOwner();
const api = connectDatabase({ DATABASE_URL: database.appUrl, DATABASE_POOL_MAX: 4 }, 'api', logger);
const auth = wireAuth({ db: api.db, env: authEnv, logger, mailer, background, clock: systemClock });
const app = createApp({
  env,
  logger,
  socketAddress: (c) => getConnInfo(c).remote.address,
  checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
  // The run sends no files yet, so it needs no storage.
  useCases: createUseCases(api.db, systemClock, inMemoryMedia().useCases),
  auth: auth.useCases,
  rateLimiter: auth.limiter,
  resolveActor: createResolveActor(auth.useCases),
});
const server = serve({ fetch: app.fetch, port: Number(port), hostname: '127.0.0.1' });

const stop = () => {
  server.close();
  void api.close().then(database.stop);
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
