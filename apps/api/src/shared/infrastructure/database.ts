import { createDatabase, type DatabaseHandle } from '@uplink/db';
import type { Env } from '../../config/env.ts';
import { describeError } from '../kernel/describe-error.ts';
import type { Logger } from '../kernel/logger.ts';

export const connectDatabase = (
  env: Pick<Env, 'DATABASE_URL' | 'DATABASE_POOL_MAX'>,
  service: 'api' | 'worker',
  logger: Logger,
): DatabaseHandle =>
  createDatabase({
    url: env.DATABASE_URL,
    maxConnections: env.DATABASE_POOL_MAX,
    applicationName: `uplink-${service}`,
    onConnectionError: (error) => {
      logger.error({ error: describeError(error) }, 'idle database connection failed');
    },
  });
