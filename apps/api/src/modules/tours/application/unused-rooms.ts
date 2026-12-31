import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { KEEP_SEEN_SECONDS, purgeRemoved } from '../../media/application/staff-media-writes.ts';
import { filesInUse, mayHaveBeenSeen, type Tour } from '../domain/tour.ts';
import type { TourImport } from '../domain/tour-import.ts';
import type { TourDependencies } from './tour-access.ts';

type Uses = {
  /** The tour before this change: what customers may have open. */
  readonly before: Tour | null;
  readonly tour: Tour | null;
  readonly tourImport: TourImport | null;
};

/**
 * Removes the rooms of earlier imports that neither the draft, nor what customers see, nor a
 * running import uses any more. Runs in the unit of work that stopped using them, with the house
 * locked. Files customers may have seen stay a day longer. Panoramas sent one by one are staff's own to remove.
 */
export const removeUnusedRooms = async (
  { media, jobs, audit }: Pick<TourDependencies, 'media' | 'jobs' | 'audit'>,
  listingId: string,
  { before, tour, tourImport }: Uses,
) => {
  const used = new Set(filesInUse(tour));
  for (const { file } of tourImport?.rooms ?? []) if (file !== null) used.add(file.id);
  const files = await media.listByListing(listingId);
  const unused = files.filter(
    ({ id, contentType }) => contentType === ROOM_PACK_CONTENT_TYPE && !used.has(id),
  );
  for (const file of unused) {
    await media.remove(file.id);
    const wasSeen = before !== null && mayHaveBeenSeen(before, file.id);
    await purgeRemoved(jobs, file, wasSeen ? KEEP_SEEN_SECONDS : 0);
  }
  if (unused.length === 0) return;
  await audit.recordSystemWrite({
    action: 'tour.rooms.clear',
    entity: 'listing',
    entityId: listingId,
    before: { rooms: unused.length },
    after: null,
  });
};
