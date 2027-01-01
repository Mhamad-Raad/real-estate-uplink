import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHttpApi } from '../src/http/index.ts';
import { failureOf } from '../src/testing/index.ts';

const LINK = 'https://storage.test/raw/file?X-Amz-Signature=secret';
const part = new Blob(['12345678']);

/** The browser's request, answered by the test. */
class FakeRequest {
  static latest: FakeRequest;
  readonly upload: { onprogress?: (event: { loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  status = 0;
  isAborted = false;
  sent: { method: string; url: string; body: unknown } | undefined;
  private address = { method: '', url: '' };
  constructor() {
    FakeRequest.latest = this;
  }
  open(method: string, url: string) {
    this.address = { method, url };
  }
  send(body: unknown) {
    this.sent = { ...this.address, body };
  }
  abort() {
    this.isAborted = true;
  }
  answer(status: number) {
    this.status = status;
    this.onload?.();
  }
}

const { staff } = createHttpApi({ baseUrl: 'https://api.test' });

beforeEach(() => {
  vi.stubGlobal('XMLHttpRequest', FakeRequest);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sending a part to storage', () => {
  it('sends the bytes to the link and reports how far it is', async () => {
    const onProgress = vi.fn();
    const sending = staff.sendUploadPart(LINK, part, { onProgress });
    const request = FakeRequest.latest;
    expect(request.sent).toEqual({ method: 'PUT', url: LINK, body: part });
    request.upload.onprogress?.({ loaded: 4 });
    request.answer(200);
    await sending;
    expect(onProgress).toHaveBeenCalledWith(4);
  });

  it.each([
    [403, 'FORBIDDEN'],
    [400, 'BAD_REQUEST'],
    [503, 'NETWORK'],
  ])('answers %i with %s, and never repeats the link', async (status, code) => {
    const failing = failureOf(staff.sendUploadPart(LINK, part));
    FakeRequest.latest.answer(status);
    const error = await failing;
    expect(error.code).toBe(code);
    expect(JSON.stringify([error.message, error.details])).not.toContain('storage.test');
  });

  it('stops the request when it is cancelled', async () => {
    const controller = new AbortController();
    const sending = staff.sendUploadPart(LINK, part, { signal: controller.signal });
    controller.abort();
    await expect(sending).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeRequest.latest.isAborted).toBe(true);
  });

  it('gives up a line that stopped moving, not one that is only slow', async () => {
    vi.useFakeTimers();
    const failing = failureOf(staff.sendUploadPart(LINK, part));
    await vi.advanceTimersByTimeAsync(50_000);
    FakeRequest.latest.upload.onprogress?.({ loaded: 1 });
    await vi.advanceTimersByTimeAsync(50_000);
    expect(FakeRequest.latest.isAborted).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await failing).code).toBe('NETWORK');
    expect(FakeRequest.latest.isAborted).toBe(true);
  });
});

describe('reading a private document', () => {
  const MEDIA = '00000000-0000-7000-8000-000000000001';
  const link = () =>
    Response.json({ url: LINK, expiresAt: new Date(Date.now() + 300_000).toISOString() });

  it('fetches the link itself, with no cookie, referrer or cache', async () => {
    const storageFetch = vi.fn(() => Promise.resolve(new Response('%PDF-')));
    const fetch = () => Promise.resolve(link());
    const api = createHttpApi({ baseUrl: 'https://api.test', fetch, storageFetch });
    expect(await (await api.staff.readDocument(MEDIA)).text()).toBe('%PDF-');
    expect(storageFetch).toHaveBeenCalledWith(
      LINK,
      expect.objectContaining({
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      }),
    );
  });

  it('waits for a slow line that still moves, and gives up one that stopped', async () => {
    vi.useFakeTimers();
    let source: ReadableStreamDefaultController<Uint8Array> | undefined;
    const storageFetch = (_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          source = controller;
        },
      });
      init.signal?.addEventListener('abort', () => source?.error(new Error('stopped')));
      return Promise.resolve(
        new Response(body, { headers: { 'content-type': 'application/pdf' } }),
      );
    };
    const api = createHttpApi({
      baseUrl: 'https://api.test',
      fetch: () => Promise.resolve(link()),
      storageFetch,
    });
    const bytes = new TextEncoder().encode('%PDF-');
    const reading = api.staff.readDocument(MEDIA);
    for (let slow = 0; slow < 3; slow += 1) {
      await vi.advanceTimersByTimeAsync(50_000);
      source?.enqueue(bytes);
    }
    await vi.advanceTimersByTimeAsync(0);
    source?.close();
    const file = await reading;
    expect([file.size, file.type]).toEqual([15, 'application/pdf']);
    const failing = failureOf(api.staff.readDocument(MEDIA));
    await vi.advanceTimersByTimeAsync(61_000);
    expect((await failing).code).toBe('NETWORK');
  });

  it('says only that the connection failed, not where it went', async () => {
    const api = createHttpApi({
      baseUrl: 'https://api.test',
      fetch: () => Promise.resolve(link()),
      storageFetch: () => Promise.reject(new TypeError(`Failed to fetch ${LINK}`)),
    });
    const error = await failureOf(api.staff.readDocument(MEDIA));
    expect(error.code).toBe('NETWORK');
    expect(`${error.message} ${error.stack ?? ''}`).not.toContain('Signature');
  });
});
