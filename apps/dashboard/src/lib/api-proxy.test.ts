// @vitest-environment node
import {
  apiErrorSchema,
  TOUR_IMPORT_MAX_BODY_BYTES,
  TOUR_SAVE_MAX_BODY_BYTES,
} from '@uplink/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createApiProxy } from './api-proxy';
import { MAX_BODY_BYTES } from './api-proxy-body';
import { forwardedIdentity } from './api-proxy-headers';
import type { ServerLog } from './server-log';

const ORIGIN = 'http://api.internal:4000';

type Sent = { url: string; init: RequestInit };

const UUID = /^[0-9a-f-]{36}$/;

const proxyWith = (answer: (sent: Sent) => Response | Promise<Response>, timeoutMs?: number) => {
  const sent: Sent[] = [];
  const logged: Parameters<ServerLog>[] = [];
  const fetch = vi.fn((url: URL | RequestInfo, init?: RequestInit) => {
    const call = { url: url instanceof Request ? url.url : url.toString(), init: init ?? {} };
    sent.push(call);
    return Promise.resolve(answer(call));
  });
  const proxy = createApiProxy({
    origin: ORIGIN,
    fetch,
    log: (...entry) => logged.push(entry),
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  return { proxy, sent, logged };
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
          'if-match': '"3"',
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
    const { 'x-request-id': requestId, ...headers } = Object.fromEntries(
      new Headers(call?.init.headers),
    );
    expect(requestId).toMatch(UUID);
    expect(headers).toEqual({
      'content-length': '10',
      'content-type': 'application/json',
      cookie: '__Host-uplink.session_token=s1; uplink.known_device=d1',
      origin: 'https://admin.example.com',
      'sec-fetch-site': 'same-origin',
      'idempotency-key': 'k1',
      'if-match': '"3"',
      'x-forwarded-for': '198.51.100.7',
      'user-agent': 'Browser/1',
    });
    expect(call?.init.body).toBeInstanceOf(Uint8Array);
    expect('duplex' in (call?.init ?? {})).toBe(false);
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

  it('tells every server on the way not to compress an answer', async () => {
    const cacheControlOf = async (headers: Record<string, string>) => {
      const { proxy } = proxyWith(() => Response.json({}, { headers }));
      const res = await proxy(browserRequest('/v1/staff/areas'));
      return res.headers.get('cache-control');
    };
    expect(await cacheControlOf({ 'cache-control': 'private, no-store' })).toBe(
      'private, no-store, no-transform',
    );
    expect(await cacheControlOf({})).toBe('private, no-store, no-transform');
  });

  it('waits longer for a finished upload than for other calls', async () => {
    const { proxy } = proxyWith(
      ({ init }) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('late', 'TimeoutError'));
          });
        }),
    );
    const timeouts = vi.spyOn(AbortSignal, 'timeout');
    void proxy(browserRequest('/v1/staff/areas'));
    void proxy(browserRequest('/v1/staff/media/m1/complete', { method: 'POST', body: '{}' }));
    await vi.waitFor(() => {
      expect(timeouts.mock.calls.flat()).toEqual([30_000, 85_000]);
    });
    timeouts.mockRestore();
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

  it('answers in the API error format when the API is down or slow, and logs the same id', async () => {
    const refused = new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    const down = proxyWith(() => Promise.reject(refused));
    const res = await down.proxy(browserRequest('/v1/staff/areas?q=private'));
    expect(res.status).toBe(502);
    const error = await errorIn(res);
    expect(error.code).toBe('NETWORK');
    expect(res.headers.get('x-request-id')).toBe(error.requestId);
    expect(down.logged).toEqual([
      [
        'error',
        'The API could not be reached',
        {
          requestId: error.requestId,
          method: 'GET',
          path: '/v1/staff/areas',
          status: 502,
          reason: 'TypeError: ECONNREFUSED',
        },
      ],
    ]);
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
    expect(slow.logged[0]?.[2]).toMatchObject({
      status: 504,
      requestId: (await errorIn(late)).requestId,
    });
  });

  it('forwards no address chain that is too long to be ours', () => {
    const long = Array.from({ length: 100 }, () => '203.0.113.250').join(', ');
    expect(forwardedIdentity(new Headers({ 'x-forwarded-for': long })).has('x-forwarded-for')).toBe(
      false,
    );
  });

  it('keeps odd paths on the API host and under the staff routes', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({}));
    for (const path of [
      '/v1/staff/%2e%2e/public/areas',
      '/v1/staff/..\\public/areas',
      '//evil.com',
    ]) {
      expect((await proxy(browserRequest(path))).status, path).toBe(404);
    }
    for (const path of ['/v1/staff/..%2fpublic/areas', '/v1/staff//evil.com']) {
      expect((await proxy(browserRequest(path))).status, path).toBe(200);
    }
    expect(sent.map(({ url }) => url)).toEqual([
      `${ORIGIN}/v1/staff/..%2fpublic/areas`,
      `${ORIGIN}/v1/staff//evil.com`,
    ]);
  });

  it('turns a redirect to the API address into one on this host, and keeps others', async () => {
    const redirect = (location: string) =>
      proxyWith(() => new Response(null, { status: 302, headers: { location } })).proxy(
        browserRequest('/v1/docs'),
      );
    const toApi = await redirect(`${ORIGIN}/v1/docs/?x=1#top`);
    expect(toApi.headers.get('location')).toBe('/v1/docs/?x=1#top');
    expect((await redirect('/v1/docs/')).headers.get('location')).toBe('/v1/docs/');
    const away = 'https://elsewhere.example/page';
    expect((await redirect(away)).headers.get('location')).toBe(away);
  });
});

describe('request bodies', () => {
  const post = (body: BodyInit, headers: HeadersInit = {}) =>
    browserRequest('/v1/staff/areas', {
      method: 'POST',
      body,
      headers,
      duplex: 'half',
    } as RequestInit);
  const streamOf = (size: number) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (let sent = 0; sent < size; sent += 1024) {
          controller.enqueue(new Uint8Array(Math.min(1024, size - sent)));
        }
        controller.close();
      },
    });

  it('refuses a body that says it is too large without reading or sending it', async () => {
    const { proxy, sent, logged } = proxyWith(() => Response.json({}));
    const res = await proxy(post(streamOf(10), { 'content-length': String(MAX_BODY_BYTES + 1) }));
    expect(res.status).toBe(413);
    const error = await errorIn(res);
    expect(error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(sent).toEqual([]);
    expect(logged[0]?.[2]).toMatchObject({ status: 413, requestId: error.requestId });
  });

  it('refuses a body that turns out too large, whatever it declared', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({}));
    const res = await proxy(post(streamOf(MAX_BODY_BYTES + 1)));
    expect(res.status).toBe(413);
    expect(sent).toEqual([]);
  });

  it('sends a body up to the limit as bytes with its length', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({}));
    expect((await proxy(post(streamOf(MAX_BODY_BYTES)))).status).toBe(200);
    expect(new Headers(sent[0]?.init.headers).get('content-length')).toBe(String(MAX_BODY_BYTES));
    expect((sent[0]?.init.body as Uint8Array).byteLength).toBe(MAX_BODY_BYTES);
  });

  it.each([
    ['/v1/staff/listings/house-1/tour/imports', 200],
    ['/v1/staff/listings/house-1/tour/imports/', 413],
    ['/v1/staff/listings/house-1/tour', 413],
    ['/v1/staff/listings/a/b/tour/imports', 413],
    ['/v1/staff/tour-imports/import-1/rooms/room-1/upload', 413],
  ])('takes the text of a tour folder on its own path only: %s', async (path, status) => {
    const { proxy } = proxyWith(() => Response.json({}));
    const send = (size: number) =>
      proxy(
        browserRequest(path, {
          method: 'POST',
          body: streamOf(size),
          duplex: 'half',
        } as RequestInit),
      );
    expect((await send(MAX_BODY_BYTES + 1)).status).toBe(status);
    expect((await send(TOUR_IMPORT_MAX_BODY_BYTES + 1)).status).toBe(413);
  });

  it('takes a whole tour when it is saved, and nowhere else', async () => {
    const { proxy } = proxyWith(() => Response.json({}));
    const save = async (path: string, size: number) =>
      (
        await proxy(
          browserRequest(path, {
            method: 'PUT',
            body: streamOf(size),
            duplex: 'half',
          } as RequestInit),
        )
      ).status;
    expect(await save('/v1/staff/listings/house-1/tour', TOUR_SAVE_MAX_BODY_BYTES)).toBe(200);
    expect(await save('/v1/staff/listings/house-1/tour', TOUR_SAVE_MAX_BODY_BYTES + 1)).toBe(413);
    expect(await save('/v1/staff/listings/house-1/tour/status', MAX_BODY_BYTES + 1)).toBe(413);
  });

  it('sends an empty body as length 0', async () => {
    const { proxy, sent } = proxyWith(() => Response.json({}));
    await proxy(browserRequest('/v1/staff/auth/sign-out', { method: 'POST' }));
    expect(new Headers(sent[0]?.init.headers).get('content-length')).toBe('0');
    expect(sent[0]?.init.body).toBeUndefined();
  });
});
