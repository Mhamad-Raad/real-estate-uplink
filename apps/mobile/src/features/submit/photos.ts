import { SUBMISSION_LIMITS } from '@uplink/contracts';
import { File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';
import type { DraftPhoto } from './draft';

export const PHOTO_LIMIT = SUBMISSION_LIMITS.photos;

export type PickedPhotos = {
  readonly photos: readonly DraftPhoto[];
  /** More were picked than there was room for, so some were left out. */
  readonly isTrimmed: boolean;
};

/** Every pick is a new copy with a new path, so the library id tells repeats apart when there is one. */
const identity = ({ assetId, uri }: DraftPhoto) => assetId ?? uri;

/**
 * The photos already chosen plus the new ones, without repeats and within the limit. Also returns
 * the copies that were not kept, so their files can be removed.
 */
export const addPhotos = (
  current: readonly DraftPhoto[],
  picked: readonly DraftPhoto[],
): PickedPhotos & { readonly dropped: readonly DraftPhoto[] } => {
  const kept = new Map<string, DraftPhoto>();
  const dropped: DraftPhoto[] = [];
  for (const photo of [...current, ...picked]) {
    const key = identity(photo);
    if (kept.has(key) || kept.size >= PHOTO_LIMIT) dropped.push(photo);
    else kept.set(key, photo);
  }
  const isTrimmed = dropped.some((photo) => !kept.has(identity(photo)));
  return { photos: [...kept.values()], isTrimmed, dropped };
};

/**
 * Deletes the picker's copies from the app cache, so photos of someone's house do not stay on the
 * phone after they are removed or the form is sent or cleared. A copy that cannot be deleted is
 * left to the system, which empties the cache folder itself; the form must not stop for it.
 */
export const discardPhotoFiles = (photos: readonly DraftPhoto[]) => {
  let failed = 0;
  for (const { uri } of photos) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch (error: unknown) {
      if (!(error instanceof Error)) throw error;
      failed += 1;
    }
  }
  return failed;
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
    .map(({ uri, assetId, width, height }) => ({ uri, assetId: assetId ?? null, width, height }));
};
