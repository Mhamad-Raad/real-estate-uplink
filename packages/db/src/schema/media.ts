import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps, id } from './columns.ts';
import { mediaFailure, mediaKind, mediaStatus } from './enums.ts';
import { listings } from './listings.ts';
import { submissions } from './submissions.ts';

/**
 * The re-encoded sizes the media worker wrote, smallest first. `key` is the JPEG's storage key,
 * which every client can show; the API turns keys into URLs. The worker also writes the same size
 * as AVIF and WebP; sample media has only the JPEG.
 */
export type MediaVariant = {
  readonly width: number;
  readonly key: string;
  readonly avifKey?: string;
  readonly webpKey?: string;
};

/**
 * A ready panorama cut into 512 px tiles, in the layout the tour viewer reads:
 * `<folderKey>/<level>/<col>_<row>.jpg`, levels smallest first.
 */
export type MediaTiles = {
  readonly folderKey: string;
  readonly levels: readonly {
    readonly width: number;
    readonly cols: number;
    readonly rows: number;
  }[];
};

export const media = pgTable(
  'media',
  {
    id: id(),
    listingId: uuid().references((): AnyPgColumn => listings.id, { onDelete: 'cascade' }),
    submissionId: uuid().references((): AnyPgColumn => submissions.id, { onDelete: 'cascade' }),
    kind: mediaKind().notNull(),
    storageKey: text().notNull().unique('media_storage_key_unique'),
    status: mediaStatus().notNull().default('uploading'),
    width: integer(),
    height: integer(),
    bytes: bigint({ mode: 'number' }),
    variants: jsonb().$type<MediaVariant[]>(),
    placeholder: text(),
    sortOrder: integer().notNull().default(0),
    // Private unless the upload says it is a public listing photo or panorama: a forgotten flag
    // must never publish a file.
    isPrivate: boolean().notNull().default(true),
    checksum: text(),
    // The type the upload said it is; the worker refuses a file whose first bytes say otherwise.
    contentType: text(),
    // The storage's multipart upload, while the file is being sent.
    uploadId: text(),
    failure: mediaFailure(),
    tiles: jsonb().$type<MediaTiles>(),
    // The cleaned copy of a document, in the private bucket; staff open it through a signed link.
    documentKey: text(),
    ...timestamps(),
  },
  (t) => [
    check('media_belongs_to_one', sql`num_nonnulls(${t.listingId}, ${t.submissionId}) <= 1`),
    // Owner agreements and what owners send with a submission are never public.
    check(
      'media_private_when_personal',
      sql`${t.isPrivate} or (${t.kind} <> 'document' and ${t.submissionId} is null)`,
    ),
    index().on(t.listingId, t.sortOrder),
    index().on(t.submissionId),
    check('media_failure_when_failed', sql`(${t.status} = 'failed') = (${t.failure} is not null)`),
    // Unfinished uploads, for the job that clears the abandoned ones.
    index('media_uploading_idx')
      .on(t.createdAt)
      .where(sql`status = 'uploading'`),
  ],
);
