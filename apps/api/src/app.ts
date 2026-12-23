import type { Context, MiddlewareHandler } from 'hono';
import type { Env } from './config/env.ts';
import { createSetAreaArchived } from './modules/areas/application/archive-area.ts';
import {
  createListPublicAreas,
  createListStaffAreas,
} from './modules/areas/application/list-areas.ts';
import { createCreateArea, createUpdateArea } from './modules/areas/application/save-area.ts';
import { createDrizzleAreaRepository } from './modules/areas/infrastructure/drizzle-area-repository.ts';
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
  hidden,
  limitBody,
  requireJson,
  securityHeaders,
} from './shared/http/guards.ts';
import { publicCache } from './shared/http/public-cache.ts';
import { byClientIp, rateLimit } from './shared/http/rate-limit.ts';
import { requestContext } from './shared/http/request-context.ts';
import { createRouter } from './shared/http/router.ts';
import { requireStaff, type ResolveActor } from './shared/http/staff-auth.ts';

type Database = Parameters<typeof createDrizzleTransactions>[0];

export type UseCases = { readonly areas: AreaUseCases; readonly settings: SettingsUseCases };

/** The use cases on Postgres. Every write and its audit entry share one transaction. */
export const createUseCases = (db: Database, clock: Clock): UseCases => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const audit = createAuditTrail(createDrizzleAuditLog(executor), clock);
  const areas = createDrizzleAreaRepository(executor);
  const settings = createDrizzleSettingsRepository(executor);
  const cities = createAreasCityDirectory(executor);
  const writes = {
    areas,
    offeredCities: createSettingsOfferedCities(executor),
    audit,
    transactions,
  };
  return {
    areas: {
      listStaffAreas: createListStaffAreas(areas),
      listPublicAreas: createListPublicAreas(areas),
      createArea: createCreateArea(writes),
      updateArea: createUpdateArea(writes),
      setAreaArchived: createSetAreaArchived({ ...writes, clock }),
    },
    settings: {
      getStaffSettings: createGetStaffSettings(settings),
      updateSettings: createUpdateSettings({ settings, cities, audit, transactions, clock }),
      getAppConfig: createGetAppConfig(settings, cities),
    },
  };
};

/**
 * Public reads per client address. Generous, because many phones share one address on mobile
 * networks; it stops a single client from flooding the API, not normal use.
 */
export const PUBLIC_READ_LIMIT: RateLimitRule = {
  name: 'public-read',
  limit: 600,
  windowSeconds: 60,
};

export type AppDependencies = {
  readonly env: Pick<Env, 'NODE_ENV' | 'CORS_ORIGINS' | 'TRUST_PROXY'>;
  readonly logger: Logger;
  readonly socketAddress: (c: Context) => string | undefined;
  readonly checkReadiness: CheckReadiness;
  readonly useCases: UseCases;
  readonly rateLimiter: RateLimiter;
  /** Who is signed in. Staff sign-in plugs in here. */
  readonly resolveActor: ResolveActor;
};

const open: MiddlewareHandler<AppEnv> = (_c, next) => next();

/**
 * The HTTP app with every route and the shared middleware. In production the API docs stay hidden
 * until staff sign-in exists, which will make them staff-only.
 */
export const createApp = (dependencies: AppDependencies) => {
  const { env, logger, socketAddress, checkReadiness, useCases } = dependencies;
  const app = createRouter();
  app.use(requestContext({ logger, trustProxy: env.TRUST_PROXY, socketAddress }));
  app.use(securityHeaders());
  app.use('/v1/*', allowOrigins(env.CORS_ORIGINS));
  app.use('/v1/*', limitBody());
  app.use('/v1/*', requireJson());
  app.onError(handleError);
  app.notFound(handleNotFound);

  app.route('/', createHealthRoutes(checkReadiness));
  const publicRead = [
    rateLimit(dependencies.rateLimiter, PUBLIC_READ_LIMIT, byClientIp),
    publicCache(),
  ];
  app.route('/', createPublicSettingsRoutes(useCases.settings, publicRead));
  app.route('/', createPublicAreaRoutes(useCases.areas, publicRead));
  app.use('/v1/staff/*', requireStaff(dependencies.resolveActor));
  app.route('/', createStaffSettingsRoutes(useCases.settings));
  app.route('/', createStaffAreaRoutes(useCases.areas));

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
