import type { Logger } from '../kernel/logger.ts';

/** What every request carries through the middleware chain. */
export type AppEnv = {
  Variables: {
    requestId: string;
    logger: Logger;
    clientIp: string | null;
  };
};
