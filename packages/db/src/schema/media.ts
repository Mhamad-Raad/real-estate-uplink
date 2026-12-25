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
import { mediaKind, mediaStatus } from './enums.ts';
import { listings } from './listings.ts';
import { submissions } from './submissions.ts';

/**
 * The re-encoded sizes the media worker wrote, smallest first. `key` is the object's storage key;
 * the API turns it into a URL.
 */
export type MediaVariant = { readonly width: number; readonly key: string };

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
  ],
);
