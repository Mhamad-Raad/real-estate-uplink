import 'server-only';
import { apiPrivateOrigin } from './api-config';
import { createApiProxy, proxyError } from './api-proxy';

/** A route handler for every method of `/v1/staff/*` and `/v1/docs`. On sample data, none exist. */
export const proxyToApi = (request: Request) => {
  const origin = apiPrivateOrigin();
  return origin === undefined
    ? proxyError(404, 'NOT_FOUND', 'No such route')
    : createApiProxy({ origin })(request);
};
