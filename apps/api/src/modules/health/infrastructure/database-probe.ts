import type { Database } from '@uplink/db';
import { sql } from 'drizzle-orm';
import type { ReadinessProbe } from '../application/check-readiness.ts';

export const createDatabaseProbe = (db: Database): ReadinessProbe => ({
  component: 'database',
  check: async () => {
    await db.execute(sql`select 1`);
  },
});
