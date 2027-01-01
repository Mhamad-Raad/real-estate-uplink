import { TOUR_IMPORT_MAX_BODY_BYTES, TOUR_SAVE_MAX_BODY_BYTES } from '@uplink/contracts';

/** The API's own limit (`MAX_BODY_BYTES` in apps/api): staff calls send small JSON only. */
export const MAX_BODY_BYTES = 64 * 1024;

/** The calls that send more, and how much the API takes of each. */
const LARGER_CALLS = [
  // The text of a tour folder's `pano.xml`.
  {
    method: 'POST',
    path: /^\/v1\/staff\/listings\/[^/]+\/tour\/imports$/,
    limit: TOUR_IMPORT_MAX_BODY_BYTES,
  },
  // A whole tour: every room with its names, doors and info points.
  {
    method: 'PUT',
    path: /^\/v1\/staff\/listings\/[^/]+\/tour$/,
    limit: TOUR_SAVE_MAX_BODY_BYTES,
  },
] as const;

/** The most a call may send to this path, as the API itself allows. */
export const bodyLimitFor = (method: string, path: string): number =>
  LARGER_CALLS.find((call) => call.method === method && call.path.test(path))?.limit ??
  MAX_BODY_BYTES;

const declaredTooLarge = (headers: Headers, limit: number) => {
  const length = Number(headers.get('content-length') ?? '0');
  return Number.isFinite(length) && length > limit;
};

const joined = (chunks: readonly Uint8Array[], size: number) => {
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

/**
 * The request body, read here in full so it goes on with a real length (no streamed upload the
 * API would have to cut off). `tooLarge` as soon as it passes `limit`, whatever the browser
 * declared; a body that says it is too large is not read at all.
 */
export const readBody = async (
  request: Request,
  limit: number = MAX_BODY_BYTES,
): Promise<Uint8Array<ArrayBuffer> | 'tooLarge'> => {
  if (declaredTooLarge(request.headers, limit)) return 'tooLarge';
  if (request.body === null) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return joined(chunks, size);
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return 'tooLarge';
    }
    chunks.push(value);
  }
};
