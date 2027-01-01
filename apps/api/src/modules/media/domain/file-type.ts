import { MediaRejection } from './media-errors.ts';
import { ROOM_PACK_TYPE, type ContentType, type MediaKind } from './media.ts';
import { isTypeOfKind } from './upload-rules.ts';

/** The first bytes the worker reads to tell a file's real type. */
export const MAGIC_BYTES = 12;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((value, index) => bytes[offset + index] === value);

const ascii = (text: string) => [...new TextEncoder().encode(text)];

/**
 * The real type of a file from its first bytes, whatever its name or declared type says. Null for
 * anything we do not take.
 */
export const detectContentType = (head: Uint8Array): ContentType | null => {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(head, ascii('RIFF')) && startsWith(head, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(head, ascii('%PDF-'))) return 'application/pdf';
  if (startsWith(head, ascii('UPLROOM1'))) return ROOM_PACK_TYPE;
  return null;
};

/**
 * The file must be what the upload said it was, and a type its kind takes; anything else is
 * refused without being opened.
 */
export const ensureRealType = (head: Uint8Array, declared: ContentType, kind: MediaKind) => {
  const real = detectContentType(head);
  if (real === null || real !== declared || !isTypeOfKind(kind, real)) {
    throw new MediaRejection('type_not_allowed');
  }
  return real;
};
