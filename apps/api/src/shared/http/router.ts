import { OpenAPIHono } from '@hono/zod-openapi';
import type { AppEnv } from './app-env.ts';
import { validationHook } from './validation-hook.ts';

/** A router whose request schemas answer bad input in the one API error format. */
export const createRouter = () => new OpenAPIHono<AppEnv>({ defaultHook: validationHook });
