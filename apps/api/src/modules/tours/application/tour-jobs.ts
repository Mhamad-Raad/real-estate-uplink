import type { Clock } from '../../../shared/kernel/clock.ts';
import type { RoomPacks } from '../../media/application/ports.ts';
import { type Tour, tourSnapshot } from '../domain/tour.ts';
import {
  draftOf,
  IDLE_AFTER_SECONDS,
  importSnapshot,
  type TourImport,
} from '../domain/tour-import.ts';
import type { TourDependencies } from './tour-access.ts';
import { removeUnusedRooms } from './unused-rooms.ts';

/** Puts the new rooms in the draft, a first tour or over the one there; customers see no change. */
const storeDraft = async (
  { tours, audit }: TourDependencies,
  tourImport: TourImport,
  current: Tour | null,
  draft: NonNullable<ReturnType<typeof draftOf>>,
) => {
  const { listingId } = tourImport;
  const saved =
    current === null
      ? await tours.create(listingId, draft)
      : await tours.save({ ...current, ...draft, version: current.version + 1 });
  await audit.recordSystemWrite({
    action: 'tour.build',
    entity: 'tour',
    entityId: saved.id,
    before: current === null ? null : tourSnapshot(current),
    after: tourSnapshot(saved),
  });
  return saved;
};

/**
 * What the media worker asks about the rooms of an import. When the last room is ready, the draft
 * is built in the same unit of work, so a room is never ready with its tour left unbuilt.
 */
export const createRoomPacks = (dependencies: TourDependencies): RoomPacks => ({
  factsOf: (mediaId) => dependencies.imports.factsOf(mediaId),
  roomReady: async (listingId) => {
    const { tours, imports, audit } = dependencies;
    const tourImport = await imports.findByListing(listingId);
    if (tourImport?.status !== 'running') return;
    const current = await tours.findByListing(listingId);
    const draft = draftOf(tourImport, current);
    if (draft === null) {
      await imports.touch(tourImport.id);
      return;
    }
    const tour = await storeDraft(dependencies, tourImport, current, draft);
    const ended = await imports.end(tourImport.id, 'finished');
    await removeUnusedRooms(dependencies, listingId, { tour, tourImport: ended });
    await audit.recordSystemWrite({
      action: 'tour.import.finish',
      entity: 'tourImport',
      entityId: tourImport.id,
      before: importSnapshot(tourImport),
      after: importSnapshot(ended),
    });
  },
});

const IDLE_BATCH = 20;

/**
 * Ends imports nothing arrived for in a day, and removes what they sent. Runs every minute in the
 * worker; answers how many it ended.
 */
export const createExpireTourImports =
  (dependencies: TourDependencies & { readonly clock: Clock }) => async (): Promise<number> => {
    const { tours, imports, listings, audit, transactions, clock } = dependencies;
    const before = new Date(clock.now().getTime() - IDLE_AFTER_SECONDS * 1000);
    let expired = 0;
    for (const { id, listingId } of await imports.findIdle(before, IDLE_BATCH)) {
      expired += await transactions.run(async () => {
        if ((await listings.lockForMedia(listingId, { deleted: true })) === null) return 0;
        const current = await imports.findById(id);
        // Something arrived, or it ended, while we waited for the house.
        if (current?.status !== 'running' || current.updatedAt >= before) return 0;
        const ended = await imports.end(id, 'expired');
        const tour = await tours.findByListing(listingId);
        await removeUnusedRooms(dependencies, listingId, { tour, tourImport: ended });
        await audit.recordSystemWrite({
          action: 'tour.import.expire',
          entity: 'tourImport',
          entityId: id,
          before: importSnapshot(current),
          after: importSnapshot(ended),
        });
        return 1;
      });
    }
    return expired;
  };
