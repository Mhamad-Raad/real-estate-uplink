import { createRoute, z } from '@hono/zod-openapi';
import { auditLog, idempotencyKeys } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createDrizzleAuditLog } from '../../src/modules/audit/infrastructure/drizzle-audit-log.ts';
import { handleError } from '../../src/shared/http/error-handler.ts';
import { idempotent } from '../../src/shared/http/idempotency.ts';
import { requestContext } from '../../src/shared/http/request-context.ts';
import { createRouter, jsonBody } from '../../src/shared/http/router.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { createDrizzleTransactions } from '../../src/shared/infrastructure/drizzle-transactions.ts';
import { createPostgresIdempotencyStore } from '../../src/shared/infrastructure/postgres-idempotency-store.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 4 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const { transactions, executor } = createDrizzleTransactions(db);
const store = createPostgresIdempotencyStore(executor);
const log = createDrizzleAuditLog(executor);

const route = createRoute({
  method: 'post',
  path: '/v1/public/things',
  request: {
    body: jsonBody(z.object({ name: z.string(), outcome: z.enum(['ok', 'fail', 'taken_over']) })),
  },
  responses: { 201: { description: 'Created' } },
});

// Each request writes a row; `fail` then breaks, as a use case would after its first write, and
// `taken_over` runs so long that a retry claims its key (done here from another connection).
const app = createRouter();
app.use(
  requestContext({ logger: memoryLogger().logger, trustProxy: false, socketAddress: () => '' }),
);
app.onError(handleError);
app.use(
  '/v1/public/*',
  idempotent({
    store,
    transactions,
    clock: { now: () => new Date() },
    scopeOf: () => 'things:install-1',
  }),
);
app.openapi(route, async (c) => {
  const { name, outcome } = c.req.valid('json');
  await log.append({
    actorId: null,
    action: 'thing.create',
    entity: 'thing',
    entityId: name,
    before: null,
    after: { name },
    ip: null,
    requestId: null,
    at: new Date(),
  });
  if (outcome === 'fail') throw new Error('the second write failed');
  if (outcome === 'taken_over') {
    const key = c.req.header('Idempotency-Key') ?? '';
    await db
      .update(idempotencyKeys)
      .set({ claimId: randomUUID() })
      .where(eq(idempotencyKeys.key, key));
  }
  return c.json({ name }, 201);
});

const send = (key: string, name: string, outcome: 'ok' | 'fail' | 'taken_over') =>
  app.request('/v1/public/things', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ name, outcome }),
  });
const rowsFor = async (name: string) =>
  db.select().from(auditLog).where(eq(auditLog.entityId, name));

describe('an idempotent write', () => {
  it('keeps the write and its saved answer together', async () => {
    expect((await send('key-kept-0001', 'kept', 'ok')).status).toBe(201);
    const retry = await send('key-kept-0001', 'kept', 'ok');
    expect(retry.headers.get('Idempotent-Replayed')).toBe('true');
    expect(await rowsFor('kept')).toHaveLength(1);
  });

  it('undoes the write of a request that failed, and frees its key', async () => {
    expect((await send('key-failed-01', 'failed', 'fail')).status).toBe(500);
    expect(await rowsFor('failed')).toEqual([]);
    expect((await send('key-failed-01', 'failed', 'fail')).status).toBe(500);
    expect(await rowsFor('failed')).toEqual([]);
  });

  it('undoes the write of a request whose key a retry took over', async () => {
    const res = await send('key-taken-001', 'taken', 'taken_over');
    expect(res.status).toBe(409);
    expect(await rowsFor('taken')).toEqual([]);
  });
});
