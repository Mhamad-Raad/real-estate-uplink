import { MEDIA_MAX_BYTES, MEDIA_TYPES, type StartMediaUploadRequest } from '@uplink/contracts';

/** What this tab sends: photos of the house, or the owner's agreement. */
export type UploadKind = 'photo' | 'document';

/** The types a picked file can be; a 360° room goes up with its tour. */
export type FileType = StartMediaUploadRequest['contentType'];

export type FileProblem = 'empty' | 'type_not_allowed' | 'file_too_large' | 'unreadable';

const HEAD_BYTES = 12;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((value, index) => bytes[offset + index] === value);

const ascii = (text: string) => [...new TextEncoder().encode(text)];

/** The real type by the first bytes, as the worker tells it; a name or a declared type can lie. */
const typeOf = (head: Uint8Array): FileType | undefined => {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(head, PNG)) return 'image/png';
  if (startsWith(head, ascii('RIFF')) && startsWith(head, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(head, ascii('%PDF-'))) return 'application/pdf';
  return undefined;
};

/** Looks at a picked file before anything is asked of the API, which checks it all again. */
export const checkFile = async (
  file: File,
  kind: UploadKind,
): Promise<{ readonly contentType: FileType } | { readonly problem: FileProblem }> => {
  if (file.size === 0) return { problem: 'empty' };
  if (file.size > MEDIA_MAX_BYTES[kind]) return { problem: 'file_too_large' };
  try {
    const contentType = typeOf(new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer()));
    const taken: readonly FileType[] = MEDIA_TYPES[kind];
    if (contentType === undefined || !taken.includes(contentType)) {
      return { problem: 'type_not_allowed' };
    }
    return { contentType };
  } catch {
    // The file was moved or deleted after it was picked, or its drive is gone.
    return { problem: 'unreadable' };
  }
};
