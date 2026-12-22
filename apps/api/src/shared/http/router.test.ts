import { createRoute, z } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { apiErrorSchema } from '../kernel/api-error.ts';
import { requestContext } from './request-context.ts';
import { createRouter, jsonBody } from './router.ts';

const route = createRoute({
  method: 'post',
  path: '/things',
  request: { body: jsonBody(z.object({ name: z.string().min(1) })) },
  responses: { 200: { description: 'Done' } },
});

const app = createRouter();
app.use(
  requestContext({ logger: memoryLogger().logger, trustProxy: false, socketAddress: () => '' }),
);
app.openapi(route, (c) => c.json({ name: c.req.valid('json').name }, 200));

describe('jsonBody', () => {
  it('checks the body against its schema', async () => {
    const res = await app.request('/things', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'house' }),
    });
    expect(await res.json()).toEqual({ name: 'house' });
  });

  it('refuses a missing body instead of passing an empty object on', async () => {
    const res = await app.request('/things', { method: 'POST' });
    expect(res.status).toBe(400);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe('VALIDATION_FAILED');
  });

  it('refuses a body that breaks the schema, without repeating it', async () => {
    const res = await app.request('/things', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '' }),
    });
    expect(res.status).toBe(400);
    const { error } = apiErrorSchema.parse(await res.json());
    expect(error.details).toEqual({
      issues: [expect.objectContaining({ path: 'name', code: 'too_small' }) as unknown],
    });
  });
});
