import { createRoute, z } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { InMemoryIdempotencyStore } from '../../../tests/support/in-memory-idempotency-store.ts';
import { inMemoryTransactions } from '../../../tests/support/in-memory-transactions.ts';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { apiErrorSchema } from '@uplink/contracts';
import { handleError } from './error-handler.ts';
import { idempotent } from './idempotency.ts';
import { requestContext } from './request-context.ts';
import { createRouter, jsonBody } from './router.ts';

const route = createRoute({
  method: 'post',
  path: '/v1/public/callbacks',
  request: { body: jsonBody(z.object({ phone: z.string() })) },
  responses: { 201: { description: 'Created' } },
});

const setup = (status: 201 | 409 | 500 = 201) => {
  const store = new InMemoryIdempotencyStore();
  const { transactions, counts } = inMemoryTransactions();
  let now = new Date('2026-12-22T10:00:00Z');
  let runs = 0;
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
      clock: { now: () => now },
      scopeOf: () => 'callbacks:install-1',
    }),
  );
  app.openapi(route, (c) => {
    runs += 1;
    if (status === 500) throw new Error('database down');
    const { phone } = c.req.valid('json');
    return c.json({ reference: `CB-${String(runs)}`, phone: phone.length }, status);
  });
  const send = (key: string | undefined, phone = '+9647501234567', query = '') =>
    app.request(`/v1/public/callbacks${query}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key === undefined ? {} : { 'Idempotency-Key': key }),
      },
      body: JSON.stringify({ phone }),
    });
  return {
    send,
    runs: () => runs,
    store,
    counts,
    later: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
};

const KEY = 'key-0001-abcdef';
const codeOf = async (res: Response) => apiErrorSchema.parse(await res.json()).error.code;

describe('idempotent', () => {
  it('runs the first request and replays the saved answer for a retry', async () => {
    const { send, runs } = setup();
    const first = await send(KEY);
    expect(first.status).toBe(201);
    const retry = await send(KEY);
    expect(retry.status).toBe(201);
    expect(retry.headers.get('Idempotent-Replayed')).toBe('true');
    expect(retry.headers.get('X-Request-Id')).not.toBeNull();
    expect(await retry.json()).toEqual(await first.json());
    expect(runs()).toBe(1);
  });

  it('still lets the route read and check the body', async () => {
    const { send } = setup();
    expect(await (await send(KEY)).json()).toEqual({ reference: 'CB-1', phone: 14 });
  });

  it('needs a well-formed key', async () => {
    const { send, runs } = setup();
    for (const key of [undefined, 'short', 'has space in it', 'x'.repeat(129)]) {
      const res = await send(key);
      expect(res.status).toBe(400);
      expect(await codeOf(res)).toBe('IDEMPOTENCY_KEY_REQUIRED');
    }
    expect(runs()).toBe(0);
  });

  it('refuses the same key with a different body', async () => {
    const { send } = setup();
    await send(KEY);
    const res = await send(KEY, '+9647700000000');
    expect(res.status).toBe(422);
    expect(await codeOf(res)).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('refuses the same key with a different query', async () => {
    const { send } = setup();
    await send(KEY, undefined, '?listing=UPL-0001');
    const res = await send(KEY, undefined, '?listing=UPL-0002');
    expect(await codeOf(res)).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('answers 409 while the first request is still running, and takes over a crashed one', async () => {
    const { send, store, later, runs } = setup();
    await send(KEY);
    // As if that first request had not answered yet.
    for (const row of store.rows.values()) row.response = null;
    const busy = await send(KEY);
    expect([busy.status, await codeOf(busy)]).toEqual([409, 'IDEMPOTENCY_IN_PROGRESS']);
    later(5 * 60 * 1000);
    expect((await send(KEY)).status).toBe(201);
    expect(runs()).toBe(2);
  });

  it('forgets a failed request and undoes its writes, so it can be retried', async () => {
    const { send, runs, counts } = setup(500);
    expect((await send(KEY)).status).toBe(500);
    expect((await send(KEY)).status).toBe(500);
    expect(runs()).toBe(2);
    expect(counts).toEqual({ started: 2, undone: 2 });
  });

  it('keeps the writes of an answer it saves', async () => {
    const { send, counts } = setup();
    await send(KEY);
    await send(KEY);
    expect(counts).toEqual({ started: 1, undone: 0 });
  });

  it('does not save a conflict answer, and undoes its writes', async () => {
    const { send, runs, counts } = setup(409);
    await send(KEY);
    await send(KEY);
    expect(runs()).toBe(2);
    expect(counts.undone).toBe(2);
  });

  it('runs again once the saved answer has expired', async () => {
    const { send, runs, later } = setup();
    await send(KEY);
    later(24 * 60 * 60 * 1000);
    await send(KEY);
    expect(runs()).toBe(2);
  });
});
