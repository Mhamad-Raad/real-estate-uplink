import { apiErrorSchema, type ApiErrorCode } from '@uplink/contracts';
import type { z } from 'zod';
import { UplinkApiError } from '../errors.ts';
import type { CallOptions } from '../port.ts';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type HttpClientOptions = {
  /** Empty in the dashboard's browser (same origin); the API's private origin on its server. */
  readonly baseUrl: string;
  readonly fetch?: FetchLike;
  /** Extra headers for every call, such as the cookie a server render forwards. */
  readonly headers?: () => Readonly<Record<string, string>>;
  /** A call that has not answered by then fails with `NETWORK`. */
  readonly timeoutMs?: number;
  /**
   * Reaches the file storage through signed links; the browser's own by default (parts then go by
   * `XMLHttpRequest`, which reports progress). No cookie or header of ours goes with it.
   */
  readonly storageFetch?: FetchLike;
  /** Told when the API says the session is gone (401 `UNAUTHENTICATED`), to send the user to sign in. */
  readonly onUnauthenticated?: () => void;
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type HttpCall<Schema extends z.ZodType> = {
  readonly method: Method;
  readonly path: string;
  /** Parameters left undefined are not sent. */
  readonly query?: Readonly<Record<string, string | undefined>>;
  readonly body?: unknown;
  /** The answer is parsed with it; an answer that does not match is an error. */
  readonly answer: Schema;
  readonly idempotencyKey?: string;
  readonly signal?: CallOptions['signal'] | undefined;
  /** For a call the API needs longer for than most. */
  readonly timeoutMs?: number;
  /** A 401 is an answer here (the session check), so `onUnauthenticated` is not told. */
  readonly signedOutIsAnswer?: boolean;
};

export type HttpClient = {
  readonly call: <Schema extends z.ZodType>(call: HttpCall<Schema>) => Promise<z.output<Schema>>;
};

const DEFAULT_TIMEOUT_MS = 15_000;

/** What a status means when the body is not the API's error format (a proxy's own page). */
const codeForStatus = (status: number): ApiErrorCode => {
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'VERSION_CONFLICT';
  if (status === 413) return 'PAYLOAD_TOO_LARGE';
  if (status === 415) return 'UNSUPPORTED_MEDIA_TYPE';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL';
  return 'BAD_REQUEST';
};

/** Retry-After in seconds; the HTTP date form is not used by our API. */
const retryAfterOf = (response: Response) => {
  const value = response.headers.get('Retry-After');
  if (value === null || !/^\d{1,6}$/.test(value.trim())) return undefined;
  return Number(value.trim());
};

const readJson = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (text === '') return undefined;
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
};

type Exchange = { readonly response: Response; readonly json: unknown };

const errorFrom = ({ response, json }: Exchange) => {
  const parsed = apiErrorSchema.safeParse(json);
  const retryAfter = retryAfterOf(response);
  const extra = retryAfter === undefined ? {} : { retryAfterSeconds: retryAfter };
  if (!parsed.success) {
    const code = codeForStatus(response.status);
    return new UplinkApiError(code, `The API answered ${String(response.status)}`, extra);
  }
  const { code, message, details, requestId } = parsed.data.error;
  return new UplinkApiError(code, message, {
    ...extra,
    requestId,
    ...(details !== undefined && { details }),
  });
};

const urlOf = (baseUrl: string, path: string, query: HttpCall<z.ZodType>['query']) => {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(name, value);
  }
  const search = params.toString();
  return `${baseUrl}${path}${search === '' ? '' : `?${search}`}`;
};

/** One signal for the caller's abort and the timeout; tells which one fired. */
const deadlineFor = (timeoutMs: number, signal: AbortSignal | undefined) => {
  const timeout = AbortSignal.timeout(timeoutMs);
  return {
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
    timedOut: () => timeout.aborted && signal?.aborted !== true,
  };
};

/** Sends the call and reads its body under one deadline. */
const exchange = async (
  fetcher: FetchLike,
  url: string,
  init: RequestInit,
  { timeoutMs, signal }: { readonly timeoutMs: number; readonly signal: AbortSignal | undefined },
): Promise<Exchange> => {
  const deadline = deadlineFor(timeoutMs, signal);
  try {
    const response = await fetcher(url, { ...init, signal: deadline.signal });
    return { response, json: await readJson(response) };
  } catch (error) {
    // A caller that gave up gets its own abort back, so the query library knows it was cancelled.
    if (signal?.aborted === true) throw error;
    const message = deadline.timedOut() ? 'The API did not answer in time' : 'No connection';
    throw new UplinkApiError('NETWORK', message);
  }
};

/**
 * Calls the API with the shared error format. Every answer is parsed with its contract schema;
 * every failure rejects with `UplinkApiError` (`NETWORK` when nothing came back). Cookies go only
 * to the same origin: the dashboard serves the staff API under its own host.
 */
export const createHttpClient = (options: HttpClientOptions): HttpClient => {
  const fetcher = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return {
    call: async ({ method, path, query, body, answer, idempotencyKey, signal, ...rest }) => {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...options.headers?.(),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(idempotencyKey !== undefined && { 'Idempotency-Key': idempotencyKey }),
      };
      const init: RequestInit = {
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        ...(body !== undefined && { body: JSON.stringify(body) }),
      };
      const url = urlOf(options.baseUrl, path, query);
      const limit = rest.timeoutMs ?? timeoutMs;
      const result = await exchange(fetcher, url, init, { timeoutMs: limit, signal });
      if (!result.response.ok) {
        const error = errorFrom(result);
        if (error.code === 'UNAUTHENTICATED' && rest.signedOutIsAnswer !== true) {
          options.onUnauthenticated?.();
        }
        throw error;
      }
      const parsed = answer.safeParse(result.json);
      if (parsed.success) return parsed.data;
      const requestId = result.response.headers.get('X-Request-Id');
      throw new UplinkApiError('INTERNAL', 'The answer does not match its contract', {
        ...(requestId !== null && { requestId }),
      });
    },
  };
};

/** One route of the API: what it is called with, and the schema of its answer. */
export const route =
  <Schema extends z.ZodType>({ call }: HttpClient, method: Method, answer: Schema) =>
  (path: string, body?: unknown, options?: CallOptions) =>
    call({
      method,
      path,
      answer,
      signal: options?.signal,
      ...(body !== undefined && { body }),
    });
