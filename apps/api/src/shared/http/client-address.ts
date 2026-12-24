import type { MiddlewareHandler } from 'hono';
import type { Logger } from '../kernel/logger.ts';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Sign-in writes are limited per client address. Without one (a proxy set up wrong) they would
 * all share one bucket, where a stranger could pause everyone, so they are refused instead.
 */
export const requireClientAddress = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!READS.has(c.req.method) && c.var.clientIp === null) {
    const message = 'The client address is unknown; check TRUST_PROXY and the proxy in front';
    return c.json(errorBody('CLIENT_ADDRESS_UNKNOWN', message, c.var.requestId), 503);
  }
  await next();
  return undefined;
};

/** One warning per process the first time a staff request comes without a client address. */
export const warnOnceWithoutClientAddress = (logger: Logger): MiddlewareHandler<AppEnv> => {
  let warned = false;
  return async (c, next) => {
    if (!warned && c.var.clientIp === null) {
      warned = true;
      logger.warn(
        { requestId: c.var.requestId },
        'staff request without a client address: check TRUST_PROXY and the proxy in front',
      );
    }
    await next();
  };
};
