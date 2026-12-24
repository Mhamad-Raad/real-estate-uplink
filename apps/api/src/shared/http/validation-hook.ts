import type { Context } from 'hono';
import type { z } from 'zod';
import type { Logger } from '../kernel/logger.ts';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

type ValidationResult = { success: true } | { success: false; error: z.ZodError };

/**
 * Answers a request that failed its schema with `VALIDATION_FAILED` and where each problem is.
 * The values that were sent are never repeated back.
 */
export const validationHook = <E extends AppEnv>(result: ValidationResult, c: Context<E>) => {
  if (result.success) return undefined;
  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    code: issue.code,
    message: issue.message,
  }));
  const logger: Logger = c.get('logger');
  const requestId: string = c.get('requestId');
  logger.warn({ code: 'VALIDATION_FAILED', issues: issues.length }, 'request refused');
  return c.json(
    errorBody('VALIDATION_FAILED', 'The request is not valid', requestId, { issues }),
    400,
  );
};
