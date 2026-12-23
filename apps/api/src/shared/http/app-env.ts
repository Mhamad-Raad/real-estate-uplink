import type { Logger } from '../kernel/logger.ts';
import type { StaffContext } from '../kernel/staff-context.ts';

/** What every request carries through the middleware chain. */
export type AppEnv = {
  Variables: {
    requestId: string;
    logger: Logger;
    clientIp: string | null;
  };
};

/** Staff routes, behind the session check: who is acting is known. */
export type StaffEnv = {
  Variables: AppEnv['Variables'] & { staffContext: StaffContext };
};
