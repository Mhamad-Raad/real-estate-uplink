import 'server-only';

/** Sample data in the browser, or the real API served under the dashboard's own `/v1/staff/*`. */
export type ApiMode = 'sample' | 'api';

const NOT_AN_ORIGIN = 'API_PRIVATE_ORIGIN must be an origin, like http://api:4000';

/**
 * Where the dashboard's server reaches the API on the private network (`API_PRIVATE_ORIGIN`).
 * It is read per request, not at build time, so one build serves every environment. Unset, the
 * dashboard runs on sample data and passes nothing on to an API.
 */
export const apiPrivateOrigin = (): string | undefined => {
  const value = process.env.API_PRIVATE_ORIGIN;
  if (value === undefined || value === '') return undefined;
  const url = URL.parse(value);
  const isOrigin =
    url !== null &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.origin === value.replace(/\/$/, '');
  if (!isOrigin) throw new Error(NOT_AN_ORIGIN);
  return url.origin;
};

export const apiMode = (): ApiMode => (apiPrivateOrigin() === undefined ? 'sample' : 'api');

const NO_API =
  'API_PRIVATE_ORIGIN is not set. A production dashboard needs the API; set DASHBOARD_SAMPLE_DATA=1 to run on sample data on purpose';

/**
 * Checked once when the server starts (`instrumentation.ts`): a malformed API_PRIVATE_ORIGIN, or a
 * production server that would quietly show sample data because it is missing, refuses to start.
 * Sample data in production needs an explicit `DASHBOARD_SAMPLE_DATA=1` (the end-to-end and speed
 * runs).
 */
export const assertApiConfig = () => {
  if (apiPrivateOrigin() !== undefined) return;
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && process.env.DASHBOARD_SAMPLE_DATA !== '1') throw new Error(NO_API);
};
