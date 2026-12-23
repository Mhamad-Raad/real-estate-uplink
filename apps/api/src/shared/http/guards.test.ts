import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { requireOrigin } from './guards.ts';
import { requestContext } from './request-context.ts';
import { createRouter } from './router.ts';

const app = createRouter();
app.use(
  requestContext({ logger: memoryLogger().logger, trustProxy: false, socketAddress: () => '' }),
);
app.use('*', requireOrigin(['https://admin.example.com']));
app.post('/write', (c) => c.json({ ok: true }));
app.get('/read', (c) => c.json({ ok: true }));

const write = (headers: Record<string, string>) =>
  app.request('/write', { method: 'POST', headers });

describe('requireOrigin', () => {
  it('lets the dashboard write', async () => {
    expect((await write({ Origin: 'https://admin.example.com' })).status).toBe(200);
  });

  it.each([
    [{ Origin: 'https://evil.example.net' }],
    [{ Origin: 'null' }],
    [{ 'Sec-Fetch-Site': 'cross-site' }],
    [{ 'Sec-Fetch-Site': 'same-site' }],
  ])('refuses a write with %o', async (headers) => {
    const res = await write(headers);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'ORIGIN_NOT_ALLOWED' } });
  });

  it('lets reads and tools without browser headers through', async () => {
    expect(
      (await app.request('/read', { headers: { Origin: 'https://evil.example.net' } })).status,
    ).toBe(200);
    expect((await write({})).status).toBe(200);
  });
});
