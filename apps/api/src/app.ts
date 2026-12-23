import type { Context, MiddlewareHandler } from 'hono';
import type { Env } from './config/env.ts';
import type { CheckReadiness } from './modules/health/application/check-readiness.ts';
import { createHealthRoutes } from './modules/health/interface/http/health-routes.ts';
import type { Logger } from './shared/kernel/logger.ts';
import type { AppEnv } from './shared/http/app-env.ts';
import { handleError, handleNotFound } from './shared/http/error-handler.ts';
import {
  allowOrigins,
  hidden,
  limitBody,
  requireJson,
  securityHeaders,
} from './shared/http/guards.ts';
import { requestContext } from './shared/http/request-context.ts';
import { createRouter } from './shared/http/router.ts';

export type AppDependencies = {
  readonly env: Pick<Env, 'NODE_ENV' | 'CORS_ORIGINS' | 'TRUST_PROXY'>;
  readonly logger: Logger;
  readonly socketAddress: (c: Context) => string | undefined;
  readonly checkReadiness: CheckReadiness;
};

const open: MiddlewareHandler<AppEnv> = (_c, next) => next();

/**
 * The HTTP app with every route and the shared middleware. In production the API docs stay hidden
 * until staff sign-in exists, which will make them staff-only.
 */
export const createApp = ({ env, logger, socketAddress, checkReadiness }: AppDependencies) => {
  const app = createRouter();
  app.use(requestContext({ logger, trustProxy: env.TRUST_PROXY, socketAddress }));
  app.use(securityHeaders());
  app.use('/v1/*', allowOrigins(env.CORS_ORIGINS));
  app.use('/v1/*', limitBody());
  app.use('/v1/*', requireJson());
  app.onError(handleError);
  app.notFound(handleNotFound);

  app.route('/', createHealthRoutes(checkReadiness));

  const docsGuard = env.NODE_ENV === 'production' ? hidden : open;
  app.get('/v1/docs', docsGuard, (c) =>
    c.json(
      app.getOpenAPI31Document({
        openapi: '3.1.0',
        info: { title: 'Uplink Real Estate API', version: '1' },
      }),
    ),
  );
  return app;
};

export type App = ReturnType<typeof createApp>;
