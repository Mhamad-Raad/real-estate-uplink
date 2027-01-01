import type { Context, MiddlewareHandler } from 'hono';
import type { Env } from './config/env.ts';
import { publicReadRules, type PublicReadLimits } from './config/public-read-rules.ts';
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
import {
  createGetBackupHealth,
  type GetBackupHealth,
} from './modules/backups/application/backup-health.ts';
import { createDrizzleWatchStore } from './modules/backups/infrastructure/drizzle-watch-store.ts';
import { createBackupRoutes } from './modules/backups/interface/http/backup-routes.ts';
import type { CheckReadiness } from './modules/health/application/check-readiness.ts';
import { createHealthRoutes } from './modules/health/interface/http/health-routes.ts';
import type { MediaUseCases } from './modules/media/application/media-use-cases.ts';
import { presentMediaUpload } from './modules/media/interface/http/media-presenters.ts';
import { createStaffMediaRoutes } from './modules/media/interface/http/media-routes.ts';
import { createGetPublicTour } from './modules/tours/application/public-tour.ts';
import type { TourUseCases } from './modules/tours/application/tour-use-cases.ts';
import { createDrizzlePublicTours } from './modules/tours/infrastructure/drizzle-public-tours.ts';
import {
  createPublicTourRoutes,
  type GetPublicTour,
} from './modules/tours/interface/http/public-tour-routes.ts';
import { createStaffTourRoutes, TOUR_BODIES } from './modules/tours/interface/http/tour-routes.ts';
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
import {
  createStaffListingRoutes,
  type ListingUseCases,
} from './modules/listings/interface/http/listing-routes.ts';
import {
  createPublicListingRoutes,
  type PublicListingUseCases,
} from './modules/listings/interface/http/public-listing-routes.ts';
import { createListingUseCases, createPublicListingUseCases } from './wiring.ts';
import type { Clock } from './shared/kernel/clock.ts';
import { createPostgresIdempotencyStore } from './shared/infrastructure/postgres-idempotency-store.ts';
import {
  idempotent,
  type IdempotencyOptions,
  type IdempotentAnswers,
} from './shared/http/idempotency.ts';
import { isPublicHouse } from './modules/listings/infrastructure/public-house-filters.ts';
import { createListingAnswers } from './modules/listings/interface/http/listing-answer.ts';
import { createMediaUrl } from './shared/http/media-url.ts';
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

/**
 * Where staff writes keep their idempotency keys. Its transactions are the use cases' own, so a
 * write and its saved answer commit together.
 */
export type StaffIdempotency = Pick<IdempotencyOptions, 'store' | 'transactions' | 'clock'>;

const BACKUP_HEALTH = { timeoutMs: 2000, keepMs: 30_000 };

export type UseCases = {
  readonly areas: AreaUseCases;
  readonly settings: SettingsUseCases;
  readonly listings: ListingUseCases;
  readonly publicListings: PublicListingUseCases;
  readonly media: MediaUseCases;
  readonly tours: TourUseCases;
  readonly getPublicTour: GetPublicTour;
  readonly idempotency: StaffIdempotency;
  readonly getBackupHealth: GetBackupHealth;
};

/**
 * The use cases on Postgres. Every write and its audit entry share one transaction. The media and
 * tour use cases also need storage and the job queue, so they are wired apart and passed in.
 */
export const createUseCases = (
  db: Database,
  clock: Clock,
  { media, tours }: Pick<UseCases, 'media' | 'tours'>,
): UseCases => {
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
    tours,
    getPublicTour: createGetPublicTour(createDrizzlePublicTours(executor, isPublicHouse)),
    listings: createListingUseCases({ executor, transactions, audit, clock }),
    publicListings: createPublicListingUseCases({ executor, clock }),
    idempotency: { store: createPostgresIdempotencyStore(executor), transactions, clock },
    getBackupHealth: createGetBackupHealth({
      ...BACKUP_HEALTH,
      store: createDrizzleWatchStore(db),
      clock,
    }),
  };
};

export type AppDependencies = {
  readonly env: PublicReadLimits &
    Pick<
      Env,
      'NODE_ENV' | 'CORS_ORIGINS' | 'TRUST_PROXY' | 'DASHBOARD_ORIGIN' | 'MEDIA_PUBLIC_ORIGIN'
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

// Staff house writes per member: far above a person at work, low enough to stop a runaway script.
const STAFF_LISTING_WRITES = { name: 'staffListings.write', limit: 120, windowSeconds: 60 };

const byStaffMember = (c: Context<AppEnv>) => c.get('actor')?.id ?? null;

/** House writes count against the member's limit first: a write that is undone still counts. */
const listingGuards = (
  idempotency: StaffIdempotency,
  rateLimiter: RateLimiter,
  answers: IdempotentAnswers,
) => ({
  writes: [rateLimit(rateLimiter, STAFF_LISTING_WRITES, byStaffMember)],
  create: [
    idempotent({
      ...idempotency,
      scopeOf: (c) => `staff-listings:${byStaffMember(c) ?? 'unknown'}`,
      answers,
    }),
  ],
});

// A rough cap on sign-in writes per address, against floods only: an office shares one address.
// The member's own browsers skip it; the use cases add the per-account and per-device limits.
const STAFF_AUTH_PER_IP = { name: 'staffAuth.ip', limit: 300, windowSeconds: 60 };

// Media writes per member: a photographer sending 40 photos makes 80 (start and finish each).
const STAFF_MEDIA_WRITES = { name: 'staffMedia.member', limit: 240, windowSeconds: 60 };

// Tour writes per member: a folder of 60 rooms is 60 sends, some of them twice.
const STAFF_TOUR_WRITES = { name: 'staffTours.member', limit: 240, windowSeconds: 60 };
// Each start reads a file of up to 2 MB; a person starts one, or goes on with it, now and then.
const STAFF_TOUR_IMPORTS = { name: 'staffTours.import', limit: 20, windowSeconds: 60 };

// The auth module's own routes check the session themselves (sign-in has to work signed out).
const AUTH_MODULE_PATHS = /^\/v1\/staff\/(auth|team)(\/|$)/;

/** Every other staff route, present or future, needs a signed-in member. */
const exceptAuthModule =
  (guard: MiddlewareHandler<AppEnv>): MiddlewareHandler<AppEnv> =>
  (c, next) =>
    AUTH_MODULE_PATHS.test(c.req.path) ? next() : guard(c, next);

/** The API document. Open while developing; staff only in production (signed in, two-factor on). */
const docsRouter = (
  app: ReturnType<typeof createRouter>,
  env: AppDependencies['env'],
  guard: ReturnType<typeof createSessionGuard>,
) => {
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
  return docs;
};

/** What the app reads without sign-in: each read with its own limit, for caches to keep. */
const mountPublicRoutes = (
  app: ReturnType<typeof createRouter>,
  { env, useCases, rateLimiter }: AppDependencies,
) => {
  const rules = publicReadRules(env);
  const guard = (rule: RateLimitRule) => [rateLimit(rateLimiter, rule, byClientIp), publicCache()];
  app.route('/', createPublicSettingsRoutes(useCases.settings, guard(rules.appConfig)));
  app.route('/', createPublicAreaRoutes(useCases.areas, guard(rules.areas)));
  const houseGuards = {
    search: guard(rules.search),
    mapPins: guard(rules.mapPins),
    detail: guard(rules.detail),
    similar: guard(rules.similar),
  };
  const mediaUrl = createMediaUrl(env.MEDIA_PUBLIC_ORIGIN);
  app.route('/', createPublicListingRoutes(useCases.publicListings, houseGuards, mediaUrl));
  app.route('/', createPublicTourRoutes(useCases.getPublicTour, guard(rules.tour), mediaUrl));
};

/** The staff routes outside the auth module, behind `requireStaff`. */
const mountStaffRoutes = (
  app: ReturnType<typeof createRouter>,
  { env, useCases, rateLimiter }: AppDependencies,
) => {
  const mediaUrl = createMediaUrl(env.MEDIA_PUBLIC_ORIGIN);
  app.route('/', createStaffSettingsRoutes(useCases.settings));
  app.route('/', createStaffAreaRoutes(useCases.areas));
  const answers = createListingAnswers(useCases.listings.getListing, mediaUrl);
  const guards = listingGuards(useCases.idempotency, rateLimiter, answers);
  app.route('/', createStaffListingRoutes(useCases.listings, guards, mediaUrl));
  const limitMediaWrites = rateLimitWrites(rateLimiter, STAFF_MEDIA_WRITES, byStaffMember);
  app.route('/', createStaffMediaRoutes(useCases.media, mediaUrl, limitMediaWrites));
  const tourGuards = {
    writes: rateLimit(rateLimiter, STAFF_TOUR_WRITES, byStaffMember),
    startImport: rateLimit(rateLimiter, STAFF_TOUR_IMPORTS, byStaffMember),
  };
  app.route(
    '/',
    createStaffTourRoutes(useCases.tours, tourGuards, mediaUrl, (started) =>
      presentMediaUpload(mediaUrl, started),
    ),
  );
};

/** The HTTP app with every route and the shared middleware. */
export const createApp = (dependencies: AppDependencies) => {
  const { env, logger, socketAddress, checkReadiness, auth, rateLimiter } = dependencies;
  const app = createRouter();
  app.use(requestContext({ logger, proxyHops: env.TRUST_PROXY, socketAddress }));
  app.use(securityHeaders());
  app.use('/v1/*', allowOrigins(env.CORS_ORIGINS));
  app.use('/v1/*', limitBody(TOUR_BODIES));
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
  app.route('/', createBackupRoutes(dependencies.useCases.getBackupHealth));
  app.route('/v1/staff/auth', createSignInRoutes(auth));
  app.route('/v1/staff/auth', createAccountRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRoutes(auth, guard));
  app.route('/v1/staff/auth', createTwoFactorRecoveryRoutes(auth, guard));
  app.route('/v1/staff/team', createTeamRoutes(auth, guard));
  mountPublicRoutes(app, dependencies);
  app.use('/v1/staff/*', exceptAuthModule(requireStaff(dependencies.resolveActor)));
  mountStaffRoutes(app, dependencies);
  app.route('/v1/docs', docsRouter(app, env, guard));
  return app;
};

export type App = ReturnType<typeof createApp>;
