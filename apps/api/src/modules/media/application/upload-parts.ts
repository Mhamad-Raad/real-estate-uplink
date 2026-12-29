import type { Media } from '../domain/media.ts';
import type { UploadedPart } from '../domain/upload-rules.ts';
import type { UploadStorage } from './ports.ts';

export type OpenUpload = {
  readonly key: string;
  readonly uploadId: string;
  readonly bytes: number;
};

/** What the storage needs to know of a file still being sent. */
export const openUploadOf = ({ storageKey, uploadId, bytes }: Media): OpenUpload => {
  if (uploadId === null || bytes === null) throw new Error('An upload has no upload id');
  return { key: storageKey, uploadId, bytes };
};

/**
 * The parts the storage has, or `joined` when an earlier finish joined them but its write was lost
 * (a timeout, a restart): the parts are gone then and the whole file is there.
 */
export const sentParts = async (
  storage: UploadStorage,
  { key, uploadId, bytes }: OpenUpload,
): Promise<readonly UploadedPart[] | 'joined'> => {
  const parts = await storage.listParts(key, uploadId);
  return parts.length === 0 && (await storage.joinedSize(key)) === bytes ? 'joined' : parts;
};
