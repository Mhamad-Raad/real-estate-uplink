// @vitest-environment node
import { apiErrorSchema } from '@uplink/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createApiProxy, forwardedIdentity } from './api-proxy';

const ORIGIN = 'http://api.internal:4000';

type Sent = { url: string; init: RequestInit };

const proxyWith = (answer: (sent: Sent) => Response | Promise<Response>, timeoutMs?: number) => {
  const sent: Sent[] = [];
  const fetch = vi.fn((url: URL | RequestInfo, init?: RequestInit) => {
    const call = { url: url instanceof Request ? url.url : url.toString(), init: init ?? {} };
    sent.push(call);
    return Promise.resolve(answer(call));
  });
  const proxy = createApiProxy({
    origin: ORIGIN,
    fetch,
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  return { proxy, sent };
};

const browserRequest = (path: string, init: RequestInit = {}) =>
  new Request(`https://admin.example.com${path}`, init);

const errorIn = async (res: Response) => apiErrorSchema.parse(await res.json()).error;

describe('the staff API proxy', () => {
  it('passes the call on unchanged, with only the headers the API reads', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({ ok: true }));
    const res = await proxy(
      browserRequest('/v1/staff/areas?cityId=c1', {
        method: 'POST',
        body: JSON.stringify({ area: 1 }),
        headers: {
          'content-type': 'application/json',
          cookie:
            'uplink_locale=ckb; __Host-uplink.session_token=s1; other=x; uplink.known_device=d1',
          origin: 'https://admin.example.com',
          'sec-fetch-site': 'same-origin',
          'idempotency-key': 'k1',
          'x-forwarded-for': '198.51.100.7',
          'user-agent': 'Browser/1',
          authorization: 'Bearer leaked',
          host: 'admin.example.com',
          'x-forwarded-host': 'evil.example',
        },
      }),
    );
    expect(res.status).toBe(200);
    const [call] = sent;
    expect(call?.url).toBe(`${ORIGIN}/v1/staff/areas?cityId=c1`);
    expect(call?.init.method).toBe('POST');
    expect(call?.init.redirect).toBe('manual');
    expect(Object.fromEntries(new Headers(call?.init.headers))).toEqual({
      'content-type': 'application/json',
      cookie: '__Host-uplink.session_token=s1; uplink.known_device=d1',
      origin: 'https://admin.example.com',
      'sec-fetch-site': 'same-origin',
      'idempotency-key': 'k1',
      'x-forwarded-for': '198.51.100.7',
      'user-agent': 'Browser/1',
    });
    expect(await new Response(call?.init.body).text()).toBe('{"area":1}');
  });

  it('passes every cookie the API sets back, and drops hop-by-hop headers', async () => {
    const headers = new Headers({ 'content-type': 'application/json', connection: 'keep-alive' });
    headers.append('set-cookie', '__Host-uplink.session_token=s; Path=/; Secure; HttpOnly');
    headers.append('set-cookie', '__Secure-uplink.known_device=d; Path=/v1/staff/auth; Secure');
    headers.set('retry-after', '30');
    const { proxy } = proxyWith(() => new Response('{}', { status: 429, headers }));
    const res = await proxy(
      browserRequest('/v1/staff/auth/sign-in', { method: 'POST', body: '{}' }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
    expect(res.headers.get('connection')).toBeNull();
    expect(res.headers.getSetCookie()).toEqual([
      '__Host-uplink.session_token=s; Path=/; Secure; HttpOnly',
      '__Secure-uplink.known_device=d; Path=/v1/staff/auth; Secure',
    ]);
  });

  it('reaches only the staff routes and the docs', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({}));
    for (const path of [
      '/v1/public/app-config',
      '/v1/staff/../public/areas',
      '/v1/staffx',
      '/v1/docs/x',
    ]) {
      const res = await proxy(browserRequest(path));
      expect(res.status, path).toBe(404);
      expect((await errorIn(res)).code).toBe('NOT_FOUND');
    }
    expect((await proxy(browserRequest('/v1/docs'))).status).toBe(200);
    expect(sent.map(({ url }) => url)).toEqual([`${ORIGIN}/v1/docs`]);
  });

  it('answers in the API error format when the API is down or slow', async () => {
    const down = proxyWith(() => Promise.reject(new TypeError('fetch failed')));
    const res = await down.proxy(browserRequest('/v1/staff/areas'));
    expect(res.status).toBe(502);
    expect((await errorIn(res)).code).toBe('NETWORK');
    const slow = proxyWith(
      ({ init }) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason as Error);
          });
        }),
      10,
    );
    const late = await slow.proxy(browserRequest('/v1/staff/areas'));
    expect(late.status).toBe(504);
  });

  it('forwards no address chain that is too long to be ours', () => {
    const long = Array.from({ length: 100 }, () => '203.0.113.250').join(', ');
    expect(forwardedIdentity(new Headers({ 'x-forwarded-for': long })).has('x-forwarded-for')).toBe(
      false,
    );
  });
});
