import type { CubeFacts } from '@uplink/pano2vr';
import type {
  ContentType,
  Media,
  MediaFailure,
  MediaKind,
  MediaVariant,
  PanoramaTiles,
} from '../domain/media.ts';
import type { UploadedPart } from '../domain/upload-rules.ts';

/** A house as the media use cases need it. */
export type MediaListing = {
  readonly id: string;
  readonly status: string;
  /** The photographer the house is assigned to; photographers work on these only. */
  readonly photographerId: string | null;
  readonly ownerAgreementMediaId: string | null;
};

/**
 * The houses files belong to. Every media write locks its house first (`lockForMedia`), then
 * writes media rows: the database trigger on `media` (added with the listings tables) bumps
 * `listings.version` after a media change house reads can see (a ready status before or after, a
 * new house, order or kind, the delete of a ready file), so it locks the media row and then the
 * house. Taking the house first everywhere keeps that one order, so no two media writes of a house
 * can deadlock, and counts read under the lock stay true until the write commits.
 */
export type MediaListings = {
  /** The house without a lock, for reads; null when there is none or it was deleted. */
  readonly find: (listingId: string) => Promise<MediaListing | null>;
  /**
   * `SELECT … FOR NO KEY UPDATE` on the house until the unit of work ends; null when there is
   * none, or when it was deleted unless `deleted` asks for those too (the worker still settles and
   * clears the files of a deleted house).
   */
  readonly lockForMedia: (
    listingId: string,
    options?: { readonly deleted: boolean },
  ) => Promise<MediaListing | null>;
  /** The house version as it is now, after the trigger's bumps. */
  readonly versionOf: (listingId: string) => Promise<number>;
  /** Points the house at its new agreement (only ever a ready document of that house). */
  readonly setAgreement: (listingId: string, mediaId: string) => Promise<void>;
};

export type NewMedia = {
  readonly id: string;
  readonly listingId: string;
  readonly kind: MediaKind;
  readonly contentType: ContentType;
  readonly bytes: number;
  readonly storageKey: string;
  readonly uploadId: string;
  readonly sortOrder: number;
  readonly isPrivate: boolean;
};

export type ReadyChanges = {
  readonly width: number | null;
  readonly height: number | null;
  readonly checksum: string;
  readonly placeholder: string | null;
  readonly variants: readonly MediaVariant[];
  readonly tiles: PanoramaTiles | null;
  readonly documentKey: string | null;
};

/** Status changes the use cases make; the repository writes exactly these columns. */
export type MediaChange =
  | { readonly status: 'processing' }
  | ({ readonly status: 'ready' } & ReadyChanges)
  | { readonly status: 'failed'; readonly failure: MediaFailure };

/** Where files are kept. Every method runs on the open unit of work. */
export type MediaRepository = {
  /** A new time-ordered id, so the upload's key is known before the row is written. */
  readonly newId: () => Promise<string>;
  readonly findById: (id: string) => Promise<Media | null>;
  /** Every file of the house, photos by their order, then rooms, then documents. */
  readonly listByListing: (listingId: string) => Promise<Media[]>;
  /** Files of a kind that count against its limit: every status but failed. */
  readonly countActive: (listingId: string, kind: MediaKind) => Promise<number>;
  /** One past the highest order of the kind in the house, 0 for the first. */
  readonly nextSortOrder: (listingId: string, kind: MediaKind) => Promise<number>;
  readonly insert: (media: NewMedia) => Promise<Media>;
  /** Changes the file only while it still has `from` status; null when it did not. */
  readonly changeStatus: (
    id: string,
    from: Media['status'],
    change: MediaChange,
  ) => Promise<Media | null>;
  readonly setPhotoOrder: (listingId: string, photoIds: readonly string[]) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
  readonly isInTour: (id: string) => Promise<boolean>;
  /** Uploads still unfinished that were started before `before`, oldest first. */
  readonly findAbandoned: (before: Date, limit: number) => Promise<Media[]>;
};

/**
 * The storage's multipart uploads into the private bucket, straight from the browser. These calls
 * go over the network, so none runs inside a unit of work: a slow storage would hold the house
 * lock and a database connection until the database ends the transaction.
 */
export type UploadStorage = {
  /** Starts an upload of `contentType` at `key`; answers its upload id. */
  readonly start: (key: string, contentType: ContentType) => Promise<string>;
  /**
   * One signed link for each of `parts`, each for that key, upload, part number and exact size only: the
   * storage refuses a part of any other size.
   */
  readonly signParts: (
    key: string,
    uploadId: string,
    parts: readonly UploadedPart[],
    expiresInSeconds: number,
  ) => Promise<{ readonly number: number; readonly url: string }[]>;
  /** The parts the storage has, by its own count, not what the client says. */
  readonly listParts: (key: string, uploadId: string) => Promise<UploadedPart[]>;
  /**
   * The size of the joined file at `key`, null when there is none. The parts are gone once they
   * are joined, so this tells a join whose write was lost from an upload never sent.
   */
  readonly joinedSize: (key: string) => Promise<number | null>;
  /** Joins the parts the storage has into the file. Parts already joined count as done. */
  readonly complete: (key: string, uploadId: string) => Promise<void>;
  /** Throws the parts away. An upload that is already gone counts as done. */
  readonly abort: (key: string, uploadId: string) => Promise<void>;
};

/** Files the worker or a removal leaves behind, cleared by the purge job. */
export type StoredObjects = {
  readonly privateKeys: readonly string[];
  readonly privatePrefixes: readonly string[];
  readonly publicPrefixes: readonly string[];
  readonly uploads: readonly { readonly key: string; readonly uploadId: string }[];
};

/** The jobs media writes start. Jobs are sent in the open unit of work and commit with it. */
export type MediaJobs = {
  readonly process: (media: Pick<Media, 'id' | 'contentType'>) => Promise<void>;
  /** `afterSeconds`: wait first, when the storage may still be writing what must go. */
  readonly purge: (objects: StoredObjects, afterSeconds?: number) => Promise<void>;
};

/**
 * The rooms a tour import sends as room packs. The tours module knows how the tiles of each go
 * together, and builds the tour once the last one is ready.
 */
export type RoomPacks = {
  /** Null when no running import sent this file. */
  readonly factsOf: (mediaId: string) => Promise<CubeFacts | null>;
  /** Runs in the unit of work that made the room ready, with its house locked. */
  readonly roomReady: (listingId: string) => Promise<void>;
};

export type RawFile = { readonly bytes: Uint8Array; readonly sha256: string };

/** Reading and writing the stored files, for the worker and the private document links. */
export type MediaFiles = {
  /** The uploaded file, refused (`upload_incomplete`) when it is larger than `maxBytes`. */
  readonly readRaw: (key: string, maxBytes: number) => Promise<RawFile>;
  /** Public files are written once under a content-hashed key and cached for good. */
  readonly writePublic: (key: string, body: Uint8Array, contentType: string) => Promise<void>;
  readonly writePrivate: (key: string, body: Uint8Array, contentType: string) => Promise<void>;
  readonly removePrivate: (keys: readonly string[]) => Promise<void>;
  /** Removes every private file under the prefix. */
  readonly removePrivatePrefix: (prefix: string) => Promise<void>;
  /** Removes every public file under the prefix. */
  readonly removePublicPrefix: (prefix: string) => Promise<void>;
  /** A link to a private file that works for `expiresInSeconds`, as a download. */
  readonly signPrivateDownload: (
    key: string,
    fileName: string,
    expiresInSeconds: number,
  ) => Promise<string>;
};

export type ImageSize = { readonly width: number; readonly height: number };
export type EncodedFile = { readonly body: Uint8Array; readonly contentType: string };
export type PhotoOutput = EncodedFile & {
  readonly width: number;
  readonly format: 'avif' | 'webp' | 'jpeg';
};

/**
 * What the API read in the tour's own file about a room's tiles, stored when the import began. The
 * worker believes these, never the pack.
 */
export type RoomPackFacts = CubeFacts;

/**
 * The image library. Every output is re-encoded from the pixels with no metadata (no EXIF, no
 * GPS), turned upright first. It throws `MediaRejection('image_unreadable')` for a file it
 * cannot read.
 */
export type ImageProcessor = {
  /** The size as shown, after the orientation tag is applied. Reads the header only. */
  readonly inspect: (bytes: Uint8Array) => Promise<ImageSize>;
  readonly photo: (
    bytes: Uint8Array,
    widths: readonly number[],
    maxPixels: number,
  ) => Promise<{ readonly outputs: PhotoOutput[]; readonly placeholder: string }>;
  /** Calls `write` for each file, so a 16K room never sits in memory as hundreds of tiles. */
  readonly panorama: (
    bytes: Uint8Array,
    plan: {
      readonly baseWidth: number;
      readonly lowWidth: number;
      readonly levels: readonly { readonly width: number }[];
    },
    maxPixels: number,
    write: (path: string, file: EncodedFile) => Promise<void>,
  ) => Promise<void>;
  /**
   * Puts the tiles of a room pack together into one panorama, covers the floor below the camera
   * and writes the same files as `panorama` does. A pack that is damaged, or whose tiles are not
   * what `facts` say, is refused as `image_unreadable`.
   */
  readonly roomPack: (
    pack: Uint8Array,
    facts: RoomPackFacts,
    write: (path: string, file: EncodedFile) => Promise<void>,
  ) => Promise<void>;
  /** A scanned agreement, as a clean JPEG. */
  readonly documentImage: (bytes: Uint8Array, maxPixels: number) => Promise<EncodedFile>;
};
