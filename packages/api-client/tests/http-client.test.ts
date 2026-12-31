import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';
import { isRefusedByApi, isRetryable, type UplinkApiError } from '../src/errors.ts';
import { createHttpApi, createHttpClient, type FetchLike } from '../src/http/index.ts';
import { failureOf } from '../src/testing/index.ts';

type Sent = { readonly url: string; readonly init: RequestInit };

/** A fetch that records what it was sent and answers with the given response. */
const fakeFetch = (respond: (sent: Sent) => Response | Promise<Response>) => {
  const sent: Sent[] = [];
  const fetch: FetchLike = async (url, init) => {
    sent.push({ url, init });
    return respond({ url, init });
  };
  return { fetch, sent };
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

const apiError = (code: string, details?: Record<string, unknown>) => ({
  error: { code, message: 'English for logs', requestId: 'req-1', ...(details && { details }) },
});

const headersOf = (sent: Sent | undefined) => new Headers(sent?.init.headers);

const answer = z.strictObject({ ok: z.literal(true) });

describe('the HTTP client', () => {
  it('sends JSON with same-origin credentials and parses the answer with its schema', async () => {
    const { fetch, sent } = fakeFetch(() => json(200, { ok: true }));
    const client = createHttpClient({ baseUrl: 'https://admin.test', fetch });
    const result = await client.call({
      method: 'POST',
      path: '/v1/staff/areas',
      query: { cityId: 'c1', parentId: undefined },
      body: { area: 1 },
      answer,
    });
    expect(result).toEqual({ ok: true });
    expect(sent[0]?.url).toBe('https://admin.test/v1/staff/areas?cityId=c1');
    expect(sent[0]?.init).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      body: '{"area":1}',
    });
    expect(headersOf(sent[0]).get('Content-Type')).toBe('application/json');
  });

  it('sends the idempotency key and the extra headers a server render forwards', async () => {
    const { fetch, sent } = fakeFetch(() => json(200, { ok: true }));
    const headers = () => ({ Cookie: 'uplink.session_token=abc' });
    const client = createHttpClient({ baseUrl: '', fetch, headers });
    await client.call({ method: 'GET', path: '/x', answer, idempotencyKey: 'key-1' });
    expect(headersOf(sent[0]).get('Idempotency-Key')).toBe('key-1');
    expect(headersOf(sent[0]).get('Cookie')).toBe('uplink.session_token=abc');
    expect(headersOf(sent[0]).has('Content-Type')).toBe(false);
  });

  it('turns the API error format into UplinkApiError with its code and details', async () => {
    const body = apiError('VERSION_CONFLICT', { entity: 'area' });
    const client = createHttpClient({ baseUrl: '', fetch: fakeFetch(() => json(409, body)).fetch });
    const error = await failureOf(client.call({ method: 'GET', path: '/x', answer }));
    expect([error.code, error.requestId, error.details]).toEqual([
      'VERSION_CONFLICT',
      'req-1',
      { entity: 'area' },
    ]);
    expect(isRetryable(error)).toBe(false);
  });

  it('reads how long to wait from the details or from Retry-After', async () => {
    const limited = json(429, apiError('RATE_LIMITED'), { 'Retry-After': '90' });
    const busy = json(503, apiError('SERVER_BUSY', { retryAfterSeconds: 5 }), {
      'Retry-After': '7',
    });
    const answers = [limited, busy];
    const client = createHttpClient({
      baseUrl: '',
      fetch: fakeFetch(() => answers.shift() ?? json(500, {})).fetch,
    });
    const first = await failureOf(client.call({ method: 'POST', path: '/x', body: {}, answer }));
    expect([first.code, first.retryAfterSeconds]).toEqual(['RATE_LIMITED', 90]);
    const second = await failureOf(client.call({ method: 'POST', path: '/x', body: {}, answer }));
    expect([second.code, second.retryAfterSeconds]).toEqual(['SERVER_BUSY', 5]);
  });

  it('names a status when the body is not the error format, such as a proxy page', async () => {
    const page = new Response('<html>Bad gateway</html>', { status: 502 });
    const client = createHttpClient({ baseUrl: '', fetch: fakeFetch(() => page).fetch });
    expect((await failureOf(client.call({ method: 'GET', path: '/x', answer }))).code).toBe(
      'INTERNAL',
    );
  });

  it('tells a refusal by the API from a 403 of a proxy or a firewall', async () => {
    const answers = [
      json(403, apiError('FORBIDDEN')),
      new Response('<html>Blocked</html>', { status: 403 }),
      json(404, apiError('NOT_FOUND')),
    ];
    const fetch = fakeFetch(() => answers.shift() ?? json(500, {})).fetch;
    const client = createHttpClient({ baseUrl: '', fetch });
    const refused = async () =>
      isRefusedByApi(await failureOf(client.call({ method: 'GET', path: '/x', answer })));
    expect([await refused(), await refused(), await refused()]).toEqual([true, false, false]);
  });

  it('refuses an answer that does not match its contract', async () => {
    const client = createHttpClient({
      baseUrl: '',
      fetch: fakeFetch(() => json(200, { ok: 'yes' })).fetch,
    });
    const error = await failureOf(client.call({ method: 'GET', path: '/x', answer }));
    expect(error.code).toBe('INTERNAL');
  });

  it('tells the app when the session is gone, but not for a wrong password', async () => {
    const answers = [
      json(401, apiError('UNAUTHENTICATED')),
      json(401, apiError('INVALID_CREDENTIALS', { triesLeft: 3 })),
    ];
    const onUnauthenticated = vi.fn();
    const fetch = fakeFetch(() => answers.shift() ?? json(500, {})).fetch;
    const client = createHttpClient({ baseUrl: '', fetch, onUnauthenticated });
    await failureOf(client.call({ method: 'GET', path: '/x', answer }));
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
    const wrong = await failureOf(client.call({ method: 'POST', path: '/x', body: {}, answer }));
    expect([wrong.code, wrong.details?.triesLeft]).toEqual(['INVALID_CREDENTIALS', 3]);
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it('answers null for no session without telling the app', async () => {
    const onUnauthenticated = vi.fn();
    const fetch = fakeFetch(() => json(401, apiError('UNAUTHENTICATED'))).fetch;
    const api = createHttpApi({ baseUrl: '', fetch, onUnauthenticated });
    expect(await api.auth.getSession()).toBeNull();
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  it('fails with NETWORK when nothing answers or the answer is too late', async () => {
    const offline = createHttpClient({
      baseUrl: '',
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    expect((await failureOf(offline.call({ method: 'GET', path: '/x', answer }))).code).toBe(
      'NETWORK',
    );
    const never: FetchLike = (_, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    const slow = createHttpClient({ baseUrl: '', fetch: never, timeoutMs: 20 });
    const late: UplinkApiError = await failureOf(slow.call({ method: 'GET', path: '/x', answer }));
    expect([late.code, late.message]).toEqual(['NETWORK', 'The API did not answer in time']);
  });

  it('gives the caller its own abort back, so a cancelled query stays cancelled', async () => {
    const never: FetchLike = (_, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    const client = createHttpClient({ baseUrl: '', fetch: never });
    const controller = new AbortController();
    const call = client.call({ method: 'GET', path: '/x', answer, signal: controller.signal });
    controller.abort();
    await expect(call).rejects.toMatchObject({ name: 'AbortError' });
  });
});
