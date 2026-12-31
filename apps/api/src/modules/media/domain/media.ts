/*
 * The words a file of a house is described with. The domain imports no package, so these are
 * written out here; `vocabulary.test.ts` fails when they drift from the shared contracts.
 */

export const MEDIA_KINDS = ['photo', 'panorama', 'document'] as const;
export const MEDIA_STATUSES = ['uploading', 'processing', 'ready', 'failed'] as const;
export const MEDIA_FAILURES = [
  'type_not_allowed',
  'upload_incomplete',
  'image_unreadable',
  'image_too_large',
  'not_panorama',
  'panorama_too_small',
  'processing_failed',
] as const;
/** The tiles of one 360° room in one file, as a tour import sends them. */
export const ROOM_PACK_TYPE = 'application/vnd.uplink.room-pack';
export const CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  ROOM_PACK_TYPE,
] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];
export type MediaStatus = (typeof MEDIA_STATUSES)[number];
export type MediaFailure = (typeof MEDIA_FAILURES)[number];
export type ContentType = (typeof CONTENT_TYPES)[number];

export const isContentType = (value: string): value is ContentType =>
  (CONTENT_TYPES as readonly string[]).includes(value);

/** One re-encoded size: the JPEG every client shows, and the smaller formats when made. */
export type MediaVariant = {
  readonly width: number;
  readonly key: string;
  readonly avifKey?: string;
  readonly webpKey?: string;
};

export type TileLevel = { readonly width: number; readonly cols: number; readonly rows: number };

/** A ready panorama's tiles: `<folderKey>/<level>/<col>_<row>.jpg`, levels smallest first. */
export type PanoramaTiles = { readonly folderKey: string; readonly levels: readonly TileLevel[] };

/** A file of a house, in any status. */
export type Media = {
  readonly id: string;
  readonly listingId: string;
  readonly kind: MediaKind;
  readonly status: MediaStatus;
  readonly failure: MediaFailure | null;
  /** Null only for sample files, which were never uploaded. */
  readonly contentType: ContentType | null;
  readonly bytes: number | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly sortOrder: number;
  readonly placeholder: string | null;
  readonly variants: readonly MediaVariant[];
  readonly tiles: PanoramaTiles | null;
  /** Where the upload goes: `raw/<listingId>/<mediaId>` in the private bucket. */
  readonly storageKey: string;
  /** The storage's multipart upload, while the file is being sent. */
  readonly uploadId: string | null;
  /** The cleaned copy of a document, in the private bucket. */
  readonly documentKey: string | null;
  readonly checksum: string | null;
  readonly isPrivate: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

/** Documents are private for good; photos and rooms are shown to customers once ready. */
export const isPrivateKind = (kind: MediaKind) => kind === 'document';

/** What the audit log keeps of a file: never its keys or its contents. */
export const mediaSnapshot = (media: Media) => ({
  listingId: media.listingId,
  kind: media.kind,
  status: media.status,
  failure: media.failure,
  contentType: media.contentType,
  bytes: media.bytes,
  sortOrder: media.sortOrder,
});
