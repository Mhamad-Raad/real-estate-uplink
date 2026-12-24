import { type ApiErrorCode, apiErrorSchema } from '@uplink/contracts';

/**
 * The dashboard serves the staff API under its own host (PLAN §10): the browser calls
 * `/v1/staff/*` here, same origin, and the dashboard's server passes each call on to the API on
 * the private network. Nothing is rewritten on the way, so the API's cookie paths, Origin check
 * and answers stay exactly as the API wrote them.
 */
export const isApiPath = (path: string) => path.startsWith('/v1/staff/') || path === '/v1/docs';

/** The request headers the API reads; the rest of the browser's headers stay here. */
const REQUEST_HEADERS = [
  'accept',
  'content-type',
  'idempotency-key',
  'origin',
  'sec-fetch-site',
] as const;

/** Hop-by-hop headers, and what `fetch` already undid (compression, length). */
const DROPPED_ANSWER_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'set-cookie',
]);

/** Our cookies only (the API's own, with or without their production prefix). */
const OUR_COOKIE = /^(?:__Host-|__Secure-)?uplink\./;
const MAX_FORWARDED_FOR = 512;
const TIMEOUT_MS = 30_000;

const ourCookies = (header: string | null) =>
  (header ?? '')
    .split(';')
    .map((pair) => pair.trim())
    .filter((pair) => OUR_COOKIE.test(pair))
    .join('; ');

/**
 * Who is asking, for a call the dashboard's server makes for a browser: its cookies, its address
 * and its user agent. `X-Forwarded-For` goes on exactly as it came in: our front proxy wrote it
 * (Next only fills it in when it is missing), so the API reads the same chain whichever way a call
 * reached it, and one `TRUST_PROXY` fits both.
 */
export const forwardedIdentity = (incoming: Headers) => {
  const headers = new Headers();
  const cookies = ourCookies(incoming.get('cookie'));
  if (cookies !== '') headers.set('cookie', cookies);
  const chain = incoming.get('x-forwarded-for');
  if (chain !== null && chain.length <= MAX_FORWARDED_FOR) headers.set('x-forwarded-for', chain);
  const agent = incoming.get('user-agent');
  if (agent !== null) headers.set('user-agent', agent);
  return headers;
};

const requestHeaders = (incoming: Headers) => {
  const headers = forwardedIdentity(incoming);
  for (const name of REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value !== null) headers.set(name, value);
  }
  return headers;
};

const answerHeaders = (upstream: Headers) => {
  const headers = new Headers();
  upstream.forEach((value, name) => {
    if (!DROPPED_ANSWER_HEADERS.has(name)) headers.set(name, value);
  });
  for (const cookie of upstream.getSetCookie()) headers.append('set-cookie', cookie);
  return headers;
};

/** An answer in the API's own error format, for when the API itself could not answer. */
export const proxyError = (status: number, code: ApiErrorCode, message: string) =>
  Response.json(
    apiErrorSchema.parse({ error: { code, message, requestId: crypto.randomUUID() } }),
    {
      status,
      headers: { 'cache-control': 'no-store' },
    },
  );

const failureOf = (error: unknown) =>
  error instanceof DOMException && error.name === 'TimeoutError'
    ? proxyError(504, 'NETWORK', 'The API did not answer in time')
    : proxyError(502, 'NETWORK', 'The API could not be reached');

type ProxyOptions = {
  /** The API on the private network, e.g. `http://api:4000`. */
  readonly origin: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
};

export const createApiProxy =
  ({ origin, fetch: send = fetch, timeoutMs = TIMEOUT_MS }: ProxyOptions) =>
  async (request: Request): Promise<Response> => {
    const { pathname, search } = new URL(request.url);
    if (!isApiPath(pathname)) return proxyError(404, 'NOT_FOUND', 'No such route');
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    try {
      const upstream = await send(new URL(`${pathname}${search}`, origin), {
        method: request.method,
        headers: requestHeaders(request.headers),
        // Streamed as it arrives; the API applies its own size limit.
        ...(hasBody && { body: request.body, duplex: 'half' }),
        redirect: 'manual',
        cache: 'no-store',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: answerHeaders(upstream.headers),
      });
    } catch (error) {
      // The browser went away: there is nobody to answer.
      if (request.signal.aborted) throw error;
      return failureOf(error);
    }
  };
