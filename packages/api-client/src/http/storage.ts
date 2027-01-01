import { UplinkApiError } from '../errors.ts';
import type { CallOptions, SendPartOptions } from '../port.ts';
import type { FetchLike } from './http-client.ts';

/** A file that moves no byte for this long is given up; a slow line that still moves is not. */
const STALLED_MS = 60_000;

const lostConnection = () => new UplinkApiError('NETWORK', 'No connection to the storage');

/** Why the storage said no. It never holds the address: a signed link is a key to the file. */
const refusal = (status: number) => {
  if (status === 403) return new UplinkApiError('FORBIDDEN', 'The storage link is no longer valid');
  if (status === 429 || status >= 500) return lostConnection();
  return new UplinkApiError('BAD_REQUEST', `The storage answered ${String(status)}`);
};

const isOk = (status: number) => status >= 200 && status < 300;

/** Calls `onStalled` once nothing moved for a while. */
const watchMoving = (onStalled: () => void) => {
  let stalled: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(stalled);
  };
  const isMoving = () => {
    stop();
    stalled = setTimeout(onStalled, STALLED_MS);
  };
  isMoving();
  return { isMoving, stop };
};

/** Ends the request when the caller gives up, or when no byte moved for a while. */
const watchOver = (
  request: XMLHttpRequest,
  signal: AbortSignal | undefined,
  onEnded: (error: Error) => void,
) => {
  const cancel = () => {
    request.abort();
    onEnded(new DOMException('The upload was cancelled', 'AbortError'));
  };
  signal?.addEventListener('abort', cancel);
  const { isMoving, stop } = watchMoving(() => {
    request.abort();
    onEnded(lostConnection());
  });
  return {
    isMoving,
    stop: () => {
      stop();
      signal?.removeEventListener('abort', cancel);
    },
  };
};

/** The browser's older request, as `fetch` cannot report how much of a body was sent. */
const sendByRequest = async (url: string, part: Blob, { signal, onProgress }: SendPartOptions) => {
  signal?.throwIfAborted();
  const request = new XMLHttpRequest();
  const { promise, resolve, reject } = Promise.withResolvers<undefined>();
  const watch = watchOver(request, signal, reject);
  request.upload.onprogress = ({ loaded }) => {
    watch.isMoving();
    onProgress?.(loaded);
  };
  request.onerror = () => {
    reject(lostConnection());
  };
  request.onload = () => {
    if (isOk(request.status)) resolve(undefined);
    else reject(refusal(request.status));
  };
  request.open('PUT', url);
  request.send(part);
  try {
    await promise;
  } finally {
    watch.stop();
  }
};

/** A request to storage: nothing of ours goes with it, and nothing of it is kept. */
const fetchPrivately = async <Result>(
  fetcher: FetchLike,
  url: string,
  init: RequestInit,
  read: (response: Response) => Promise<Result>,
): Promise<Result> => {
  try {
    const response = await fetcher(url, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
    if (!isOk(response.status)) throw refusal(response.status);
    return await read(response);
  } catch (error) {
    if (error instanceof UplinkApiError) throw error;
    // The browser's own error may name the address, so it goes no further.
    throw lostConnection();
  }
};

export const sendPart = async (
  storageFetch: FetchLike | undefined,
  url: string,
  part: Blob,
  options: SendPartOptions = {},
): Promise<void> => {
  if (storageFetch === undefined) {
    await sendByRequest(url, part, options);
    return;
  }
  const { signal, onProgress } = options;
  const init = { method: 'PUT', body: part, ...(signal !== undefined && { signal }) };
  await fetchPrivately(storageFetch, url, init, () => Promise.resolve());
  onProgress?.(part.size);
};

/** The bytes as they come, telling after each piece. */
const readPieces = async (response: Response, onPiece: () => void): Promise<Blob> => {
  const reader = response.body?.getReader();
  if (reader === undefined) return response.blob();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    pieces.push(next.value);
    onPiece();
  }
  return new Blob(pieces, { type: response.headers.get('content-type') ?? '' });
};

export const readPrivateFile = async (
  storageFetch: FetchLike | undefined,
  url: string,
  options?: CallOptions,
): Promise<Blob> => {
  const stalled = new AbortController();
  const watch = watchMoving(() => {
    stalled.abort();
  });
  const signal =
    options?.signal === undefined
      ? stalled.signal
      : AbortSignal.any([options.signal, stalled.signal]);
  const fetcher = storageFetch ?? ((input, init) => globalThis.fetch(input, init));
  try {
    return await fetchPrivately(fetcher, url, { method: 'GET', signal }, (response) =>
      readPieces(response, watch.isMoving),
    );
  } finally {
    watch.stop();
  }
};
