import type { Context, MiddlewareHandler, Next } from 'hono';
import { requestId } from 'hono/request-id';
import { routePath } from 'hono/route';
import type { Logger } from '../kernel/logger.ts';
import type { AppEnv } from './app-env.ts';
import { resolveClientIp } from './client-ip.ts';

export type RequestContextOptions = {
  readonly logger: Logger;
  readonly trustProxy: boolean;
  /** Reads the address of the connection; the runtime adapter supplies it. */
  readonly socketAddress: (c: Context) => string | undefined;
};

const ids = requestId({ headerName: 'X-Request-Id', limitLength: 64 });

/**
 * Gives each request an id (a valid incoming X-Request-Id is kept), a logger bound to it, and the
 * client address; then logs one line per request with the route pattern, never the raw URL.
 */
export const requestContext = ({
  logger,
  trustProxy,
  socketAddress,
}: RequestContextOptions): MiddlewareHandler<AppEnv> => {
  const track = async (c: Context<AppEnv>, next: Next): Promise<void> => {
    const started = performance.now();
    const requestLogger = logger.child({ requestId: c.var.requestId });
    c.set('logger', requestLogger);
    c.set(
      'clientIp',
      resolveClientIp({ trustProxy }, c.req.header('X-Forwarded-For'), socketAddress(c)),
    );
    await next();
    requestLogger.info(
      {
        method: c.req.method,
        route: routePath(c, -1),
        status: c.res.status,
        durationMs: Math.round(performance.now() - started),
      },
      'request done',
    );
  };
  return async (c, next) => {
    await ids(c, () => track(c, next));
  };
};
