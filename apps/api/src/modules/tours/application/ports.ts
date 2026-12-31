import type { CubeFacts } from '@uplink/pano2vr';
import type { Folder, ImportStatus, TourImport } from '../domain/tour-import.ts';
import type { Draft, PublishedTour, Tour } from '../domain/tour.ts';

/**
 * A house's tour. Every method runs on the open unit of work, and every write holds the house lock
 * (`MediaListings.lockForMedia`), taken first, as media writes do.
 */
export type TourRepository = {
  readonly findByListing: (listingId: string) => Promise<Tour | null>;
  /** A house's first tour, at version 1, not published. */
  readonly create: (listingId: string, draft: Draft) => Promise<Tour>;
  /** Writes the draft, the published copy and the version over what is stored. */
  readonly save: (tour: Tour) => Promise<Tour>;
};

/** The one import of each house. Same rules as `TourRepository`. */
export type TourImportRepository = {
  readonly findByListing: (listingId: string) => Promise<TourImport | null>;
  readonly findById: (id: string) => Promise<TourImport | null>;
  /** Starts an import in the place of one that ended. */
  readonly start: (listingId: string, folder: Folder) => Promise<TourImport>;
  /** The room's file from now on; something arrived, so the import is not idle. */
  readonly setRoomFile: (importId: string, roomId: string, mediaId: string) => Promise<void>;
  /** Something arrived for the import. */
  readonly touch: (importId: string) => Promise<void>;
  /** Ends the import and forgets its rooms. */
  readonly end: (id: string, status: Exclude<ImportStatus, 'running'>) => Promise<TourImport>;
  /** How the tiles of this file go together, while its import runs. */
  readonly factsOf: (mediaId: string) => Promise<CubeFacts | null>;
  /** Running imports nothing arrived for since `before`, oldest first. */
  readonly findIdle: (
    before: Date,
    limit: number,
  ) => Promise<{ readonly id: string; readonly listingId: string }[]>;
};

/** What customers see. Its own port, which reads nothing of the draft. */
export type PublicTours = {
  /** The published tour of a house customers may see. */
  readonly findByCode: (code: string) => Promise<PublishedTour | null>;
};
