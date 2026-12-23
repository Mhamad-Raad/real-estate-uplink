import { staff } from '@uplink/db';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { handleError } from '../../src/shared/http/error-handler.ts';
import { requestContext } from '../../src/shared/http/request-context.ts';
import { createRouter } from '../../src/shared/http/router.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { memoryLogger } from '../support/logger.ts';

const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 2 },
  'api',
  memoryLogger().logger,
);
afterAll(close);

const EMAIL = 'private.person@example.com';

describe('a failed query in the logs', () => {
  it('shows the SQL and the constraint, never the values sent', async () => {
    const log = memoryLogger();
    const app = createRouter();
    app.use(requestContext({ logger: log.logger, trustProxy: false, socketAddress: () => '' }));
    app.onError(handleError);
    app.post('/staff', async (c) => {
      await db.insert(staff).values({ name: 'Private Person', email: EMAIL });
      return c.json({ ok: true }, 201);
    });

    expect((await app.request('/staff', { method: 'POST' })).status).toBe(201);
    const res = await app.request('/staff', { method: 'POST' });

    expect(res.status).toBe(500);
    const failure = log.lines.find((line) => line.message === 'request failed');
    expect(failure?.fields).toMatchObject({
      error: {
        code: '23505',
        constraint: 'staff_email_unique',
        table: 'staff',
        query: expect.stringContaining('insert into "staff"') as unknown,
      },
    });
    const everything = JSON.stringify(log.lines) + (await res.text());
    expect(everything).not.toContain(EMAIL);
    expect(everything).not.toContain('Private Person');
  });
});
