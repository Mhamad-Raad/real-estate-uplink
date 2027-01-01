import { type ApiErrorCode, apiErrorSchema } from '@uplink/contracts';
import { bodyLimitFor, readBody } from './api-proxy-body';
import { answerHeaders, requestHeaders } from './api-proxy-headers';
import { type ServerLog, serverLog } from './server-log';

/**
 * The dashboard serves the staff API under its own host (PLAN §10): the browser calls
 * `/v1/staff/*` here, same origin, and the dashboard's server passes each call on to the API on
 * the private network. Nothing is rewritten on the way, so the API's cookie paths, Origin check
 * and answers stay exactly as the API wrote them (a redirect to the API's own address aside).
 */
export const isApiPath = (path: string) => path.startsWith('/v1/staff/') || path === '/v1/docs';

const TIMEOUT_MS = 30_000;
/** Finishing an upload joins its parts in storage first; just under what the browser waits. */
const FINISH_TIMEOUT_MS = 85_000;
const FINISH_PATH = /^\/v1\/staff\/media\/[^/]+\/complete$/;

const timeoutFor = (path: string) => (FINISH_PATH.test(path) ? FINISH_TIMEOUT_MS : TIMEOUT_MS);

/** An answer in the API's own error format, for when the API itself could not answer. */
export const proxyError = (
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId: string = crypto.randomUUID(),
) =>
  Response.json(apiErrorSchema.parse({ error: { code, message, requestId } }), {
    status,
    headers: { 'cache-control': 'no-store', 'x-request-id': requestId },
  });

const isTimeout = (error: unknown) =>
  error instanceof DOMException && error.name === 'TimeoutError';

/** Why a call failed, for the log: the error's name and its system code, never its text. */
const reasonOf = (error: unknown) => {
  if (!(error instanceof Error)) return 'unknown';
  const { cause } = error;
  const code =
    typeof cause === 'object' && cause !== null && 'code' in cause && typeof cause.code === 'string'
      ? `: ${cause.code}`
      : '';
  return `${error.name}${code}`;
};

type ProxyOptions = {
  /** The API on the private network, e.g. `http://api:4000`. */
  readonly origin: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  readonly log?: ServerLog;
};

type Call = { readonly requestId: string; readonly method: string; readonly path: string };

const bodyOf = async (request: Request, path: string) =>
  request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : readBody(request, bodyLimitFor(request.method, path));

export const createApiProxy = ({
  origin,
  fetch: send = fetch,
  timeoutMs,
  log = serverLog,
}: ProxyOptions) => {
  const failed = (call: Call, error: unknown) => {
    const [status, message] = isTimeout(error)
      ? [504, 'The API did not answer in time']
      : [502, 'The API could not be reached'];
    log('error', message, { ...call, status, reason: reasonOf(error) });
    return proxyError(status, 'NETWORK', message, call.requestId);
  };
  return async (request: Request): Promise<Response> => {
    const { pathname, search } = new URL(request.url);
    const call = { requestId: crypto.randomUUID(), method: request.method, path: pathname };
    if (!isApiPath(pathname)) return proxyError(404, 'NOT_FOUND', 'No such route', call.requestId);
    const body = await bodyOf(request, pathname);
    if (body === 'tooLarge') {
      log('warn', 'A request body was too large', { ...call, status: 413 });
      const message = 'The request body is too large';
      return proxyError(413, 'PAYLOAD_TOO_LARGE', message, call.requestId);
    }
    const headers = requestHeaders(request.headers, call.requestId);
    if (body !== undefined) headers.set('content-length', String(body.byteLength));
    try {
      const upstream = await send(new URL(`${pathname}${search}`, origin), {
        method: request.method,
        headers,
        ...(body !== undefined && body.byteLength > 0 && { body }),
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(timeoutMs ?? timeoutFor(pathname)),
        ]),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: answerHeaders(upstream.headers, origin),
      });
    } catch (error) {
      // The browser went away: there is nobody to answer.
      if (request.signal.aborted) throw error;
      return failed(call, error);
    }
  };
};
