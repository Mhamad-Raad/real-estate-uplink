import { MediaRuleError } from './media-errors.ts';
import { ROOM_PACK_TYPE, type ContentType, type MediaKind } from './media.ts';

const MIB = 1024 * 1024;

/** The types and the largest size each kind takes (the contracts say the same; a test checks). */
export const UPLOAD_LIMITS: Readonly<
  Record<MediaKind, { readonly types: readonly ContentType[]; readonly maxBytes: number }>
> = {
  photo: { types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 40 * MIB },
  panorama: { types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 80 * MIB },
  document: { types: ['application/pdf', 'image/jpeg', 'image/png'], maxBytes: 20 * MIB },
};

/** Whether the worker opens this type for this kind. Rooms also come packed, from a tour import. */
export const isTypeOfKind = (kind: MediaKind, type: ContentType) =>
  UPLOAD_LIMITS[kind].types.includes(type) || (kind === 'panorama' && type === ROOM_PACK_TYPE);

/** How many files of a kind one house may hold, failed ones not counted. */
export const MAX_FILES: Readonly<Record<MediaKind, number>> = {
  photo: 40,
  panorama: 60,
  // The current agreement plus a few older ones kept until staff remove them.
  document: 10,
};

/** Signed part links last this long; an upload not finished an hour after it began is cleared. */
export const UPLOAD_LINK_SECONDS = 15 * 60;
export const ABANDONED_AFTER_SECONDS = 4 * UPLOAD_LINK_SECONDS;

// S3 and R2 take parts of at least 5 MiB (all but the last) and at most 10,000 parts.
const MIN_PART_BYTES = 8 * MIB;
const MAX_PARTS = 10_000;

export type UploadRequest = {
  readonly kind: MediaKind;
  readonly contentType: ContentType;
  readonly bytes: number;
};

/** Refuses a type the kind does not take, an empty or too large file, or one file too many. */
export const ensureUploadAllowed = (request: UploadRequest, filesOfKind: number) => {
  const limits = UPLOAD_LIMITS[request.kind];
  if (!limits.types.includes(request.contentType)) throw new MediaRuleError('type_not_allowed');
  if (!Number.isInteger(request.bytes) || request.bytes < 1 || request.bytes > limits.maxBytes) {
    throw new MediaRuleError('file_too_large');
  }
  if (filesOfKind >= MAX_FILES[request.kind]) throw new MediaRuleError('too_many_files');
};

export type PartPlan = { readonly partSize: number; readonly count: number };

/** Equal parts of at least 8 MiB; the last holds the rest. */
export const planParts = (bytes: number): PartPlan => {
  const partSize = Math.max(MIN_PART_BYTES, Math.ceil(bytes / MAX_PARTS));
  return { partSize, count: Math.ceil(bytes / partSize) };
};

/** The exact size of each part, in order: the plan's size, and the rest in the last. */
export const partSizesOf = (bytes: number): number[] => {
  const { partSize, count } = planParts(bytes);
  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? bytes - partSize * (count - 1) : partSize,
  );
};

/** The upload's key, chosen by the API: the client never names where its file goes. */
export const rawKeyOf = (listingId: string, mediaId: string) => `raw/${listingId}/${mediaId}`;

/** A part of an upload, planned or sent. */
export type UploadedPart = { readonly number: number; readonly size: number };

/** The parts of the plan that are not in `sent`, each with the size it must have. */
export const missingParts = (bytes: number, sent: readonly UploadedPart[]): UploadedPart[] =>
  partSizesOf(bytes)
    .map((size, index) => ({ number: index + 1, size }))
    .filter(
      (part) => !sent.some(({ number, size }) => number === part.number && size === part.size),
    );

/**
 * How long new part links of an upload may last: 15 minutes, but never past the moment the upload
 * is cleared. An upload already due to be cleared gets none.
 */
export const linkSecondsLeft = (startedAt: Date, now: Date) => {
  const age = Math.max(0, Math.ceil((now.getTime() - startedAt.getTime()) / 1000));
  const seconds = Math.min(UPLOAD_LINK_SECONDS, ABANDONED_AFTER_SECONDS - age);
  if (seconds < 1) throw new MediaRuleError('upload_expired');
  return seconds;
};

/**
 * The storage's own list of parts must be exactly the plan for the declared size: parts 1 to n,
 * each of the planned size but the last, adding up to the declared bytes. Anything else (a part
 * missing, a larger file than declared) refuses the completion.
 */
export const ensureUploadComplete = (bytes: number, parts: readonly UploadedPart[]) => {
  const sizes = partSizesOf(bytes);
  const sorted = [...parts].sort((a, b) => a.number - b.number);
  const matches =
    sorted.length === sizes.length &&
    sorted.every((part, index) => part.number === index + 1 && part.size === sizes[index]);
  if (!matches) throw new MediaRuleError('upload_incomplete');
};
