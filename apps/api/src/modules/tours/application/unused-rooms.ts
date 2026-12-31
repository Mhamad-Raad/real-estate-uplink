import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { purgeRemoved } from '../../media/application/staff-media-writes.ts';
import { filesInUse, type Tour } from '../domain/tour.ts';
import type { TourImport } from '../domain/tour-import.ts';
import type { TourDependencies } from './tour-access.ts';

/**
 * How long the files of a room stay once no tour uses it: an app or a cache that still shows the
 * earlier tour goes on working.
 */
const KEEP_SECONDS = 24 * 60 * 60;

type Uses = { readonly tour: Tour | null; readonly tourImport: TourImport | null };

/**
 * Removes the rooms of earlier imports that neither the draft, nor what customers see, nor a
 * running import uses any more. Runs in the unit of work that stopped using them, with the house
 * locked. Panoramas sent one by one are staff's own to remove.
 */
export const removeUnusedRooms = async (
  { media, jobs, audit }: Pick<TourDependencies, 'media' | 'jobs' | 'audit'>,
  listingId: string,
  { tour, tourImport }: Uses,
) => {
  const used = new Set(filesInUse(tour));
  for (const { file } of tourImport?.rooms ?? []) if (file !== null) used.add(file.id);
  const files = await media.listByListing(listingId);
  const unused = files.filter(
    ({ id, contentType }) => contentType === ROOM_PACK_CONTENT_TYPE && !used.has(id),
  );
  for (const file of unused) {
    await media.remove(file.id);
    await purgeRemoved(jobs, file, KEEP_SECONDS);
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
