import { SUBMISSION_LIMITS } from '@uplink/contracts';
import { launchImageLibraryAsync } from 'expo-image-picker';
import type { DraftPhoto } from './draft';

export const PHOTO_LIMIT = SUBMISSION_LIMITS.photos;

export type PickedPhotos = {
  readonly photos: readonly DraftPhoto[];
  /** More were picked than there was room for, so some were left out. */
  readonly isTrimmed: boolean;
};

/** The photos already chosen plus the new ones, without repeats and within the limit. */
export const addPhotos = (
  current: readonly DraftPhoto[],
  picked: readonly DraftPhoto[],
): PickedPhotos => {
  const byUri = new Map<string, DraftPhoto>();
  for (const photo of [...current, ...picked]) {
    if (!byUri.has(photo.uri)) byUri.set(photo.uri, photo);
  }
  const all = [...byUri.values()];
  return { photos: all.slice(0, PHOTO_LIMIT), isTrimmed: all.length > PHOTO_LIMIT };
};

/**
 * Opens the system photo picker, which needs no library permission. Null when the owner closes
 * it without choosing. Never call it with no room left: a limit of 0 means no limit.
 */
export const pickPhotos = async (room: number): Promise<readonly DraftPhoto[] | null> => {
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: Math.max(1, room),
    orderedSelection: true,
  });
  if (result.canceled) return null;
  return result.assets
    .filter(({ type }) => type !== 'video' && type !== 'pairedVideo')
    .map(({ uri, width, height }) => ({ uri, width, height }));
};
