import type { Context, MiddlewareHandler } from 'hono';
import type { Env } from './config/env.ts';
import type { AuthUseCases } from './modules/auth/application/use-cases.ts';
import { createAccountRoutes } from './modules/auth/interface/http/account-routes.ts';
import {
  createSessionGuard,
  type SignedInEnv,
  unlessKnownDevice,
} from './modules/auth/interface/http/session-middleware.ts';
import { createSignInRoutes } from './modules/auth/interface/http/sign-in-routes.ts';
import { createTeamRoutes } from './modules/auth/interface/http/team-routes.ts';
import {
  createTwoFactorRecoveryRoutes,
  createTwoFactorRoutes,
} from './modules/auth/interface/http/two-factor-routes.ts';
import { createSetAreaArchived } from './modules/areas/application/archive-area.ts';
import {
  createListPublicAreas,
  createListStaffAreas,
} from './modules/areas/application/list-areas.ts';
import { createCreateArea, createUpdateArea } from './modules/areas/application/save-area.ts';
import { createDrizzleAreaRepository } from './modules/areas/infrastructure/drizzle-area-repository.ts';
import { createDrizzleAreaUsage } from './modules/areas/infrastructure/drizzle-area-usage.ts';
import { createSettingsOfferedCities } from './modules/areas/infrastructure/settings-offered-cities.ts';
import {
  type AreaUseCases,
  createPublicAreaRoutes,
  createStaffAreaRoutes,
} from './modules/areas/interface/http/area-routes.ts';
import { createAuditTrail } from './modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from './modules/audit/infrastructure/drizzle-audit-log.ts';
import type { CheckReadiness } from './modules/health/application/check-readiness.ts';
import { createHealthRoutes } from './modules/health/interface/http/health-routes.ts';
import type { MediaUseCases } from './modules/media/application/media-use-cases.ts';
import { mediaUrls } from './modules/media/interface/http/media-presenters.ts';
import { createStaffMediaRoutes } from './modules/media/interface/http/media-routes.ts';
import { createGetAppConfig } from './modules/settings/application/get-app-config.ts';
import {
  createGetStaffSettings,
  createUpdateSettings,
} from './modules/settings/application/staff-settings.ts';
import { createAreasCityDirectory } from './modules/settings/infrastructure/areas-city-directory.ts';
import { createDrizzleSettingsRepository } from './modules/settings/infrastructure/drizzle-settings-repository.ts';
import {
  createPublicSettingsRoutes,
  createStaffSettingsRoutes,
  type SettingsUseCases,
} from './modules/settings/interface/http/settings-routes.ts';
import type { Clock } from './shared/kernel/clock.ts';
import type { Logger } from './shared/kernel/logger.ts';
import type { RateLimiter, RateLimitRule } from './shared/kernel/rate-limit.ts';
import { createDrizzleTransactions } from './shared/infrastructure/drizzle-transactions.ts';
import type { AppEnv } from './shared/http/app-env.ts';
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
import { publicCache } from './shared/http/public-cache.ts';
import { byClientIp, rateLimit, rateLimitWrites } from './shared/http/rate-limit.ts';
import { requestContext } from './shared/http/request-context.ts';
import { createRouter, createStaffRouter } from './shared/http/router.ts';

import { requireStaff, type ResolveActor } from './shared/http/staff-auth.ts';

type Database = Parameters<typeof createDrizzleTransactions>[0];

export type UseCases = {
  readonly areas: AreaUseCases;
  readonly settings: SettingsUseCases;
  readonly media: MediaUseCases;
};

/**
 * The use cases on Postgres. Every write and its audit entry share one transaction. The media use
 * cases also need storage and the job queue, so they are wired apart and passed in.
 */
export const createUseCases = (db: Database, clock: Clock, media: MediaUseCases): UseCases => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const audit = createAuditTrail(createDrizzleAuditLog(executor), clock);
  const areas = createDrizzleAreaRepository(executor);
  const settings = createDrizzleSettingsRepository(executor);
  const cities = createAreasCityDirectory(executor);
  const writes = {
    areas,
    offeredCities: createSettingsOfferedCities(executor),
    usage: createDrizzleAreaUsage(executor),
    audit,
    transactions,
  };
  return {
    areas: {
      listStaffAreas: createListStaffAreas(areas),
      listPublicAreas: createListPublicAreas(areas, writes.offeredCities),
      createArea: createCreateArea(writes),
      updateArea: createUpdateArea(writes),
      setAreaArchived: createSetAreaArchived({ ...writes, clock }),
    },
    settings: {
      getStaffSettings: createGetStaffSettings(settings),
      updateSettings: createUpdateSettings({ settings, cities, audit, transactions, clock }),
      getAppConfig: createGetAppConfig(settings, cities),
    },
    media,
  };
};

/** One limit per public read, so a flood of one cannot use up the other's. */
export const publicReadRules = (
  env: Pick<Env, 'RATE_LIMIT_APP_CONFIG_PER_MINUTE' | 'RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE'>,
) => ({
  appConfig: {
    name: 'public-app-config',
    limit: env.RATE_LIMIT_APP_CONFIG_PER_MINUTE,
    windowSeconds: 60,
  } satisfies RateLimitRule,
  areas: {
    name: 'public-areas',
    limit: env.RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE,
    windowSeconds: 60,
  } satisfies RateLimitRule,
});

export type AppDependencies = {
  readonly env: Pick<
    Env,
    | 'NODE_ENV'
    | 'CORS_ORIGINS'
    | 'TRUST_PROXY'
    | 'DASHBOARD_ORIGIN'
    | 'RATE_LIMIT_APP_CONFIG_PER_MINUTE'
    | 'RATE_LIMIT_PUBLIC_AREAS_PER_MINUTE'
    | 'MEDIA_PUBLIC_ORIGIN'
  >;
  readonly logger: Logger;
  readonly socketAddress: (c: Context) => string | undefined;
  readonly checkReadiness: CheckReadiness;
  readonly useCases: UseCases;
  readonly auth: AuthUseCases;
  readonly rateLimiter: RateLimiter;
  /** Who is signed in, for the staff routes outside the auth module. */
  readonly resolveActor: ResolveActor;
};

// A rough cap on sign-in writes per address, against floods only: an office shares one address.
// The member's own browsers skip it; the use cases add the per-account and per-device limits.
const STAFF_AUTH_PER_IP = { name: 'staffAuth.ip', limit: 300, windowSeconds: 60 };

// Media writes per member: a photographer sending 40 photos makes 80 (start and finish each).
const STAFF_MEDIA_WRITES = { name: 'staffMedia.member', limit: 240, windowSeconds: 60 };

// The auth module's own routes check the session themselves (sign-in has to work signed out).
const AUTH_MODULE_PATHS = /^\/v1\/staff\/(auth|team)(\/|$)/;

/** Every other staff route, present or future, needs a signed-in member. */
const exceptAuthModule =
  (guard: MiddlewareHandler<AppEnv>): MiddlewareHandler<AppEnv> =>
  (c, next) =>
    AUTH_MODULE_PATHS.test(c.req.path) ? next() : guard(c, next);

/** The staff routes outside the auth module, behind `requireStaff`. */
const mountStaffRoutes = (
  app: ReturnType<typeof createRouter>,
  { env, useCases, rateLimiter }: AppDependencies,
) => {
  app.route('/', createStaffSettingsRoutes(useCases.settings));
  app.route('/', createStaffAreaRoutes(useCases.areas));
  const byMember = (c: Context<AppEnv>) => c.var.actor?.id ?? null;
  const limitMediaWrites = rateLimitWrites(rateLimiter, STAFF_MEDIA_WRITES, byMember);
  const urlOf = mediaUrls(env.MEDIA_PUBLIC_ORIGIN);
  app.route('/', createStaffMediaRoutes(useCases.media, urlOf, limitMediaWrites));
};

/** The HTTP app with every route and the shared middleware. */
export const createApp = (dependencies: AppDependencies) => {
  const { env, logger, socketAddress, checkReadiness, useCases, auth, rateLimiter } = dependencies;
  const app = createRouter();
  app.use(requestContext({ logger, proxyHops: env.TRUST_PROXY, socketAddress }));
  app.use(securityHeaders());
  app.use('/v1/*', allowOrigins({ public: env.CORS_ORIGINS, dashboard: env.DASHBOARD_ORIGIN }));
  app.use('/v1/*', limitBody());
  app.use('/v1/*', requireJson());
  app.use('/v1/staff/*', requireOrigin([env.DASHBOARD_ORIGIN]));
  if (env.NODE_ENV === 'production') app.use('/v1/staff/*', warnOnceWithoutClientAddress(logger));
  app.use('/v1/staff/auth/*', requireClientAddress());
  app.use(
    '/v1/staff/auth/*',
    unlessKnownDevice(auth, rateLimitWrites(rateLimiter, STAFF_AUTH_PER_IP, byClientIp)),
  );
  app.onError(handleError);
  app.notFound(handleNotFound);

  const guard = createSessionGuard(auth);
  app.route('/', createHealthRoutes(checkReadiness));
  app.route('/v1/staff/auth', createSignInRoutes(auth));
  app.route('/v1/staff/auth', createAccountRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRecoveryRoutes(auth, guard));
  app.route('/v1/staff/team', createTeamRoutes(auth, guard));
  const rules = publicReadRules(env);
  const publicRead = (rule: RateLimitRule) => [
    rateLimit(rateLimiter, rule, byClientIp),
    publicCache(),
  ];
  app.route('/', createPublicSettingsRoutes(useCases.settings, publicRead(rules.appConfig)));
  app.route('/', createPublicAreaRoutes(useCases.areas, publicRead(rules.areas)));
  app.use('/v1/staff/*', exceptAuthModule(requireStaff(dependencies.resolveActor)));
  mountStaffRoutes(app, dependencies);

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
