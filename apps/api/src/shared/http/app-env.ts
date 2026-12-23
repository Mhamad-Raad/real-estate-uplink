import type { Logger } from '../kernel/logger.ts';
import type { Actor } from '../kernel/permissions/index.ts';

/** What every request carries through the middleware chain. */
export type AppEnv = {
  Variables: {
    requestId: string;
    logger: Logger;
    clientIp: string | null;
    /** The signed-in staff member, set by `requireStaff` on staff routes only. */
    actor: Actor | undefined;
  };
};
