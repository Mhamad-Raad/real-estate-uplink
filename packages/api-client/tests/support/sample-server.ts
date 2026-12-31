import {
  type ApiErrorCode,
  archiveAreaRequestSchema,
  createAreaRequestSchema,
  listingFiltersOf,
  listingSearchParamsSchema,
  listingSearchRequestOf,
  mapPinSearchParamsSchema,
  passwordConfirmationSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signInRequestSchema,
  twoFactorVerifyRequestSchema,
  updateAreaRequestSchema,
  updateSettingsRequestSchema,
} from '@uplink/contracts';
import type { z } from 'zod';
import type { StaffAuthApi } from '../../src/auth-port.ts';
import { isUplinkApiError, UplinkApiError } from '../../src/errors.ts';
import type { FetchLike } from '../../src/http/index.ts';
import type { UplinkApi } from '../../src/port.ts';
import { HOUSE_ROUTE, staffHouseRoutes } from './sample-house-routes.ts';
import { MEDIA_ROUTE, staffMediaRoutes } from './sample-media-routes.ts';
import { TOUR_IMPORT_ROUTE, tourRoutes } from './sample-tour-routes.ts';

/** Status codes as the API's error handler picks them. */
const STATUS: Partial<Record<ApiErrorCode, number>> = {
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  TWO_FACTOR_INVALID: 401,
  TWO_FACTOR_CHALLENGE_EXPIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  RATE_LIMITED: 429,
  RESET_TOKEN_INVALID: 422,
  LISTING_PRICE_INVALID: 422,
  LISTING_STATUS_INVALID: 422,
  IDEMPOTENCY_KEY_REUSED: 422,
  SERVER_BUSY: 503,
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const failed = (error: unknown, status?: number) => {
  if (!isUplinkApiError(error)) throw error;
  const { code, message, details, retryAfterSeconds } = error;
  const headers: Record<string, string> =
    retryAfterSeconds === undefined ? {} : { 'Retry-After': String(retryAfterSeconds) };
  const body = { error: { code, message, requestId: 'fake', ...(details && { details }) } };
  return json(status ?? STATUS[code] ?? 400, body, headers);
};

/** Refused before any rule ran, as the API's validation hook does: 400. */
class RefusedAtEdge extends UplinkApiError {}

export const parsed = <Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
): z.output<Schema> => {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  throw new RefusedAtEdge('VALIDATION_FAILED', 'The request is not valid');
};

export type Route = (body: unknown, url: URL, headers: Headers) => Promise<unknown>;
type Api = UplinkApi & { readonly auth: StaffAuthApi };

const ACCEPTED = { accepted: true };

const sessionOrSignIn = async (auth: StaffAuthApi) => {
  const session = await auth.getSession();
  if (session === null) throw new UplinkApiError('UNAUTHENTICATED', 'Sign in first');
  return { session };
};

const areaRoutes = ({ staff }: Api): Record<string, Route> => ({
  'GET /v1/staff/areas': (_, url) => {
    const cityId = url.searchParams.get('cityId');
    return staff.listAreas(cityId === null ? {} : { cityId });
  },
  'POST /v1/staff/areas': (body) => staff.createArea(parsed(createAreaRequestSchema, body)),
  'PUT /v1/staff/areas/:id': (body, url) =>
    staff.updateArea(idIn(url), parsed(updateAreaRequestSchema, body)),
  'POST /v1/staff/areas/:id/archive': (body, url) =>
    staff.setAreaArchived(idIn(url), parsed(archiveAreaRequestSchema, body)),
  'GET /v1/staff/settings': () => staff.getSettings(),
  'PUT /v1/staff/settings': (body) =>
    staff.updateSettings(parsed(updateSettingsRequestSchema, body)),
});

const HOUSE_PATH = /^\/v1\/public\/listings\/([^/]+)(\/similar|\/tour)?$/;
const codeIn = (url: URL) => decodeURIComponent(HOUSE_PATH.exec(url.pathname)?.[1] ?? '');

const publicHouseRoutes = ({ public: api }: Api): Record<string, Route> => ({
  'GET /v1/public/listings': (_, url) => {
    const params = parsed(listingSearchParamsSchema, Object.fromEntries(url.searchParams));
    const { filters, page } = listingSearchRequestOf(params);
    return api.searchListings(filters, page);
  },
  'GET /v1/public/map-pins': (_, url) => {
    const params = parsed(mapPinSearchParamsSchema, Object.fromEntries(url.searchParams));
    return api.listMapPins(listingFiltersOf(params));
  },
  'GET /v1/public/listings/:code': (_, url) => api.getListing(codeIn(url)),
  'GET /v1/public/listings/:code/similar': (_, url) => api.listSimilar(codeIn(url)),
});

const authRoutes = ({ auth }: Api): Record<string, Route> => ({
  'POST /v1/staff/auth/sign-in': (body) => auth.signIn(parsed(signInRequestSchema, body)),
  'POST /v1/staff/auth/two-factor/verify': (body) =>
    auth.verifyTwoFactor(parsed(twoFactorVerifyRequestSchema, body)),
  'POST /v1/staff/auth/two-factor/setup': (body) =>
    auth.startTwoFactor(parsed(passwordConfirmationSchema, body).password),
  'POST /v1/staff/auth/sign-out': () => auth.signOut().then(() => ACCEPTED),
  'GET /v1/staff/auth/session': () => sessionOrSignIn(auth),
  'POST /v1/staff/auth/password/reset-request': (body) =>
    auth.requestPasswordReset(parsed(passwordResetRequestSchema, body)).then(() => ACCEPTED),
  'POST /v1/staff/auth/password/reset': (body) =>
    auth.resetPassword(parsed(passwordResetConfirmSchema, body)).then(() => ACCEPTED),
});

const AREA_PATH = /^\/v1\/staff\/areas\/([^/]+)(\/archive)?$/;
const idIn = (url: URL) => decodeURIComponent(AREA_PATH.exec(url.pathname)?.[1] ?? '');
const routeKey = (method: string, path: string) => {
  const known = path
    .replace(
      AREA_PATH,
      (_, __, archive: string | undefined) => `/v1/staff/areas/:id${archive ?? ''}`,
    )
    .replace(
      HOUSE_PATH,
      (_, __, rest: string | undefined) => `/v1/public/listings/:code${rest ?? ''}`,
    )
    .replace(
      HOUSE_ROUTE,
      (_, __, rest: string | undefined) => `/v1/staff/listings/:id${rest ?? ''}`,
    )
    .replace(TOUR_IMPORT_ROUTE, (_, __, ___, rest: string) => `/v1/staff/tour-imports/:id/${rest}`)
    .replace(MEDIA_ROUTE, (_, __, rest: string | undefined) => `/v1/staff/media/:id${rest ?? ''}`);
  return `${method} ${known}`;
};

/**
 * A stand-in for the API, in memory: answers the HTTP adapter's calls from the sample adapter,
 * with the API's error format and status codes. Lets the HTTP adapter run the contract suites.
 */
export const sampleServer = (api: Api): FetchLike => {
  const routes = {
    ...areaRoutes(api),
    ...staffHouseRoutes(api.staff),
    ...staffMediaRoutes(api.staff),
    ...tourRoutes(api),
    ...publicHouseRoutes(api),
    ...authRoutes(api),
  };
  return async (input, init) => {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    const route = routes[routeKey(method, url.pathname)];
    if (route === undefined) return failed(new UplinkApiError('NOT_FOUND', 'No such route'));
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    try {
      const answer = await route(body, url, new Headers(init.headers));
      if (method === 'DELETE') return new Response(null, { status: 204 });
      const isCreate =
        method === 'POST' && /^\/v1\/staff\/(areas|listings|.*\/uploads)$/.test(url.pathname);
      return json(isCreate ? 201 : 200, answer);
    } catch (error) {
      return failed(error, error instanceof RefusedAtEdge ? 400 : undefined);
    }
  };
};
