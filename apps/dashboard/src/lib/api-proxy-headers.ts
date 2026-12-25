/** The request headers the API reads; the rest of the browser's headers stay here. */
const REQUEST_HEADERS = [
  'accept',
  'content-type',
  'idempotency-key',
  'if-match',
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
  'location',
]);

/** Our cookies only (the API's own, with or without their production prefix). */
const OUR_COOKIE = /^(?:__Host-|__Secure-)?uplink\./;
const MAX_FORWARDED_FOR = 512;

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

/** What goes to the API: the browser's identity, the headers it reads, and our request id. */
export const requestHeaders = (incoming: Headers, requestId: string) => {
  const headers = forwardedIdentity(incoming);
  for (const name of REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set('x-request-id', requestId);
  return headers;
};

/**
 * A redirect to the API's private address would send the browser somewhere it cannot reach and
 * name a host it must not learn, so it becomes the same path on this host. Others stay.
 */
const publicLocation = (location: string, origin: string) => {
  const url = URL.parse(location, origin);
  if (url === null) return null;
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : location;
};

/**
 * `no-transform` keeps every server on the way (Next, Cloudflare) from compressing the answer: a
 * compressed answer that mixes secrets with what the caller sent leaks them by its size (BREACH).
 */
const uncompressed = (cacheControl: string | null) =>
  `${cacheControl ?? 'private, no-store'}, no-transform`;

export const answerHeaders = (upstream: Headers, origin: string) => {
  const headers = new Headers();
  upstream.forEach((value, name) => {
    if (!DROPPED_ANSWER_HEADERS.has(name)) headers.set(name, value);
  });
  headers.set('cache-control', uncompressed(upstream.get('cache-control')));
  for (const cookie of upstream.getSetCookie()) headers.append('set-cookie', cookie);
  const location = upstream.get('location');
  const rewritten = location === null ? null : publicLocation(location, origin);
  if (rewritten !== null) headers.set('location', rewritten);
  return headers;
};
