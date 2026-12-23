import { OpenAPIHono, type z } from '@hono/zod-openapi';
import type { AppEnv, StaffEnv } from './app-env.ts';
import { validationHook } from './validation-hook.ts';

/** A router whose request schemas answer bad input in the one API error format. */
export const createRouter = () => new OpenAPIHono<AppEnv>({ defaultHook: validationHook });

/** A router for routes behind the staff session check (see the auth module). */
export const createStaffRouter = <E extends StaffEnv = StaffEnv>() =>
  new OpenAPIHono<E>({ defaultHook: validationHook });

/**
 * The request body of a route. Always use this: without `required`, a request that sends no JSON
 * skips the schema and the handler gets an empty object typed as if it were valid.
 */
export const jsonBody = <T extends z.ZodType>(schema: T) => ({
  required: true,
  content: { 'application/json': { schema } },
});
