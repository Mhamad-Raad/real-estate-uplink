import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import {
  ensureListingTakesTours,
  ensureRunning,
  importSnapshot,
  importToContinue,
  type TourImport,
} from '../domain/tour-import.ts';
import { type HashText, readFolder } from './read-folder.ts';
import { allowedHouse, type TourDependencies } from './tour-access.ts';
import { removeUnusedRooms } from './unused-rooms.ts';

/** The house's import under way, or how its last one ended; null when it never had one. */
export const createGetTourImport =
  ({ imports, listings }: Pick<TourDependencies, 'imports' | 'listings'>) =>
  async (context: StaffContext, listingId: string): Promise<TourImport | null> => {
    allowedHouse(context, 'dashboard.view', await listings.find(listingId));
    return imports.findByListing(listingId);
  };

export type TourImportPlan = {
  readonly tourImport: TourImport;
  /** What to send for each room, in the order it goes into the room pack. */
  readonly files: readonly { readonly roomId: string; readonly paths: readonly string[] }[];
};

/**
 * Starts an import from the text of a folder's `pano.xml`, or goes on with the one under way when
 * it is of the same folder: a retry, a page opened again or another computer. The tour the house
 * has stays as it is until every room is ready.
 */
export const createStartTourImport =
  (dependencies: TourDependencies & { readonly hashText: HashText }) =>
  async (
    context: StaffContext,
    { listingId, panoXml }: { readonly listingId: string; readonly panoXml: string },
  ): Promise<TourImportPlan> => {
    const { listings, imports, audit, transactions, hashText } = dependencies;
    // Before the file is read, so only those who may build tours have the API read one.
    allowedHouse(context, 'tour.build', await listings.find(listingId));
    const { folder, filesByRoom } = readFolder(panoXml, hashText);
    const tourImport = await transactions.run(async () => {
      const house = allowedHouse(context, 'tour.build', await listings.lockForMedia(listingId));
      ensureListingTakesTours(house.status);
      const current = importToContinue(await imports.findByListing(listingId), folder.hash);
      if (current !== null) return current;
      const started = await imports.start(listingId, folder);
      await audit.recordStaffWrite(context, {
        action: 'tour.import.start',
        entity: 'tourImport',
        entityId: started.id,
        before: null,
        after: importSnapshot(started),
      });
      return started;
    });
    const files = tourImport.rooms.map(({ id, key }) => ({
      roomId: id,
      paths: filesByRoom.get(key) ?? [],
    }));
    return { tourImport, files };
  };

/** Finds a running import, locks its house, and reads it again: true until the work ends. */
export const lockRunningImport = async (
  { imports, listings }: Pick<TourDependencies, 'imports' | 'listings'>,
  context: StaffContext,
  importId: string,
) => {
  const found = await imports.findById(importId);
  if (found === null) throw new NotFoundError('tourImport');
  const house = allowedHouse(context, 'tour.build', await listings.lockForMedia(found.listingId));
  const tourImport = await imports.findById(importId);
  // Another import took its place while we waited for the house.
  if (tourImport === null) throw new NotFoundError('tourImport');
  ensureRunning(tourImport);
  return { tourImport, house };
};

/** Stops an import and removes what it sent. The house's tour stays as it is. */
export const createCancelTourImport =
  (dependencies: TourDependencies) =>
  async (context: StaffContext, importId: string): Promise<TourImport> =>
    dependencies.transactions.run(async () => {
      const { tours, imports, audit } = dependencies;
      const { tourImport: before } = await lockRunningImport(dependencies, context, importId);
      const ended = await imports.end(importId, 'cancelled');
      const tour = await tours.findByListing(before.listingId);
      await removeUnusedRooms(dependencies, before.listingId, {
        before: tour,
        tour,
        tourImport: ended,
      });
      await audit.recordStaffWrite(context, {
        action: 'tour.import.cancel',
        entity: 'tourImport',
        entityId: importId,
        before: importSnapshot(before),
        after: importSnapshot(ended),
      });
      return ended;
    });
