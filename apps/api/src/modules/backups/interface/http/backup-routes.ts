import { createRoute, z } from '@hono/zod-openapi';
import { createRouter } from '../../../../shared/http/router.ts';
import type { CheckBackups } from '../../application/check-backups.ts';

const backupsSchema = z.object({ status: z.enum(['ok', 'problem']) }).openapi('Backups');

const content = { 'application/json': { schema: backupsSchema } };

const backups = createRoute({
  method: 'get',
  path: '/health/backups',
  tags: ['health'],
  summary: 'The database backups work',
  responses: {
    200: { description: 'Backups are fine', content },
    503: { description: 'A backup failed, is late, or changes are not being saved', content },
  },
});

/**
 * For the check that runs outside our server (.github/workflows/staging-backups.yml), which still
 * speaks up when the worker or our email is down. Public: it says that something is wrong, not what.
 */
export const createBackupRoutes = (checkBackups: CheckBackups) =>
  createRouter().openapi(backups, async (c) => {
    const { problems } = await checkBackups();
    c.header('Cache-Control', 'no-store');
    if (problems.length === 0) return c.json({ status: 'ok' as const }, 200);
    c.var.logger.error({ problems }, 'backup problem');
    return c.json({ status: 'problem' as const }, 503);
  });
