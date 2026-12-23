import type { Context } from 'hono';
import type { Env } from './config/env.ts';
import type { AuthUseCases } from './modules/auth/application/use-cases.ts';
import { createAccountRoutes } from './modules/auth/interface/http/account-routes.ts';
import {
  createSessionGuard,
  type SignedInEnv,
} from './modules/auth/interface/http/session-middleware.ts';
import { createSignInRoutes } from './modules/auth/interface/http/sign-in-routes.ts';
import { createTeamRoutes } from './modules/auth/interface/http/team-routes.ts';
import {
  createTwoFactorRecoveryRoutes,
  createTwoFactorRoutes,
} from './modules/auth/interface/http/two-factor-routes.ts';
import type { CheckReadiness } from './modules/health/application/check-readiness.ts';
import { createHealthRoutes } from './modules/health/interface/http/health-routes.ts';
import type { Logger } from './shared/kernel/logger.ts';
import type { RateLimiter } from './shared/kernel/rate-limit.ts';
import { handleError, handleNotFound } from './shared/http/error-handler.ts';
import {
  allowOrigins,
  limitBody,
  requireJson,
  requireOrigin,
  securityHeaders,
} from './shared/http/guards.ts';
import {
  requireClientAddress,
  warnOnceWithoutClientAddress,
} from './shared/http/client-address.ts';
import { byClientIp, rateLimitWrites } from './shared/http/rate-limit.ts';
import { requestContext } from './shared/http/request-context.ts';
import { createRouter, createStaffRouter } from './shared/http/router.ts';

export type AppDependencies = {
  readonly env: Pick<Env, 'NODE_ENV' | 'CORS_ORIGINS' | 'TRUST_PROXY' | 'DASHBOARD_ORIGIN'>;
  readonly logger: Logger;
  readonly socketAddress: (c: Context) => string | undefined;
  readonly checkReadiness: CheckReadiness;
  readonly auth: AuthUseCases;
  readonly limiter: RateLimiter;
};

// A rough cap on sign-in writes per address; the use cases add the per-account lockout.
const STAFF_AUTH_PER_IP = { name: 'staffAuth.ip', limit: 60, windowSeconds: 60 };

/** The HTTP app with every route and the shared middleware. */
export const createApp = (dependencies: AppDependencies) => {
  const { env, logger, socketAddress, checkReadiness, auth, limiter } = dependencies;
  const app = createRouter();
  app.use(requestContext({ logger, proxyHops: env.TRUST_PROXY, socketAddress }));
  app.use(securityHeaders());
  app.use('/v1/*', allowOrigins({ public: env.CORS_ORIGINS, dashboard: env.DASHBOARD_ORIGIN }));
  app.use('/v1/*', limitBody());
  app.use('/v1/*', requireJson());
  app.use('/v1/staff/*', requireOrigin([env.DASHBOARD_ORIGIN]));
  if (env.NODE_ENV === 'production') app.use('/v1/staff/*', warnOnceWithoutClientAddress(logger));
  app.use('/v1/staff/auth/*', requireClientAddress());
  app.use('/v1/staff/auth/*', rateLimitWrites(limiter, STAFF_AUTH_PER_IP, byClientIp));
  app.onError(handleError);
  app.notFound(handleNotFound);

  const guard = createSessionGuard(auth);
  app.route('/', createHealthRoutes(checkReadiness));
  app.route('/v1/staff/auth', createSignInRoutes(auth));
  app.route('/v1/staff/auth', createAccountRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRecoveryRoutes(auth, guard));
  app.route('/v1/staff/team', createTeamRoutes(auth, guard));

  // Open while developing; staff only in production (signed in, two-factor on).
  const docs = createStaffRouter<SignedInEnv>();
  if (env.NODE_ENV === 'production') docs.use('*', guard());
  docs.get('/', (c) =>
    c.json(
      app.getOpenAPI31Document({
        openapi: '3.1.0',
        info: { title: 'Uplink Real Estate API', version: '1' },
      }),
    ),
  );
  app.route('/v1/docs', docs);
  return app;
};

export type App = ReturnType<typeof createApp>;
