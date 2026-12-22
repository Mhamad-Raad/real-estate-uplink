import { createRoute, z } from '@hono/zod-openapi';
import { createRouter } from '../../../../shared/http/router.ts';
import type { CheckReadiness, Readiness } from '../../application/check-readiness.ts';

const liveSchema = z.object({ status: z.literal('ok') }).openapi('Live');

const readySchema = z
  .object({
    status: z.enum(['ready', 'not_ready']),
    components: z.array(z.object({ component: z.string(), ok: z.boolean() })),
  })
  .openapi('Ready');

const health = createRoute({
  method: 'get',
  path: '/health',
  tags: ['health'],
  summary: 'The process is running',
  responses: {
    200: { description: 'Running', content: { 'application/json': { schema: liveSchema } } },
  },
});

const ready = createRoute({
  method: 'get',
  path: '/ready',
  tags: ['health'],
  summary: 'The API can serve traffic',
  responses: {
    200: { description: 'Ready', content: { 'application/json': { schema: readySchema } } },
    503: { description: 'Not ready', content: { 'application/json': { schema: readySchema } } },
  },
});

/** Public output: which component is down, never why. */
const presentReadiness = (readiness: Readiness) => ({
  status: readiness.ready ? ('ready' as const) : ('not_ready' as const),
  components: readiness.components.map(({ component, ok }) => ({ component, ok })),
});

export const createHealthRoutes = (checkReadiness: CheckReadiness) =>
  createRouter()
    .openapi(health, (c) => c.json({ status: 'ok' as const }, 200))
    .openapi(ready, async (c) => {
      const readiness = await checkReadiness();
      for (const item of readiness.components) {
        if (!item.ok)
          c.var.logger.error({ component: item.component, reason: item.reason }, 'not ready');
      }
      return readiness.ready
        ? c.json(presentReadiness(readiness), 200)
        : c.json(presentReadiness(readiness), 503);
    });
