import { createRoute, z } from '@hono/zod-openapi';
import { createRouter } from '../../../../shared/http/router.ts';
import type { GetBackupHealth } from '../../application/backup-health.ts';

const backupsSchema = z.object({ status: z.enum(['ok', 'problem']) }).openapi('Backups');

const content = { 'application/json': { schema: backupsSchema } };

const backups = createRoute({
  method: 'get',
  path: '/health/backups',
  tags: ['health'],
  summary: 'The database backups work',
  responses: {
    200: { description: 'Backups are fine', content },
    503: {
      description: 'A backup failed or is late, changes were not saved, or nobody is watching',
      content,
    },
  },
});

/**
 * For the check that runs outside our server (.github/workflows/staging-backups.yml), which still
 * speaks up when the worker, our email or the database is down. Public: it says that something is wrong, not what.
 */
export const createBackupRoutes = (getBackupHealth: GetBackupHealth) => {
  let wasOk = true;
  return createRouter().openapi(backups, async (c) => {
    const health = await getBackupHealth();
    // Anyone can ask as often as they like, so only a change is worth a line.
    if (health.ok !== wasOk) {
      wasOk = health.ok;
      if (health.ok) c.var.logger.info({}, 'backups are fine again');
      else c.var.logger.error({ problems: health.problems, error: health.error }, 'backup problem');
    }
    c.header('Cache-Control', 'no-store');
    return health.ok
      ? c.json({ status: 'ok' as const }, 200)
      : c.json({ status: 'problem' as const }, 503);
  });
};
