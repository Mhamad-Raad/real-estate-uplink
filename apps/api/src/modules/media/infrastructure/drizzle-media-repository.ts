import { media, tours, tourScenes } from '@uplink/db';
import { and, asc, eq, inArray, lt, ne, sql } from 'drizzle-orm';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Executor } from '../../../shared/infrastructure/drizzle-transactions.ts';
import type { MediaChange, MediaRepository } from '../application/ports.ts';
import { isContentType, type Media, type MediaKind } from '../domain/media.ts';

type Row = typeof media.$inferSelect;

const toMedia = (row: Row): Media => {
  if (row.listingId === null)
    throw new Error('A media row of a submission reached the media module');
  return {
    id: row.id,
    listingId: row.listingId,
    kind: row.kind,
    status: row.status,
    failure: row.failure,
    contentType:
      row.contentType !== null && isContentType(row.contentType) ? row.contentType : null,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    sortOrder: row.sortOrder,
    placeholder: row.placeholder,
    variants: row.variants ?? [],
    tiles: row.tiles,
    storageKey: row.storageKey,
    uploadId: row.uploadId,
    documentKey: row.documentKey,
    checksum: row.checksum,
    isPrivate: row.isPrivate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

const columnsOf = (change: MediaChange): Partial<typeof media.$inferInsert> => {
  switch (change.status) {
    case 'processing':
      return { status: 'processing', failure: null, uploadId: null };
    case 'ready':
      return {
        status: 'ready',
        failure: null,
        width: change.width,
        height: change.height,
        checksum: change.checksum,
        placeholder: change.placeholder,
        variants: [...change.variants],
        tiles: change.tiles,
        documentKey: change.documentKey,
      };
    case 'failed':
      return { status: 'failed', failure: change.failure };
    default:
      return assertNever(change);
  }
};

const KIND_ORDER = sql`case ${media.kind} when 'photo' then 0 when 'panorama' then 1 else 2 end`;

const ofListing = (listingId: string, kind: MediaKind) =>
  and(eq(media.listingId, listingId), eq(media.kind, kind));

type Reads = Pick<
  MediaRepository,
  'newId' | 'findById' | 'listByListing' | 'countActive' | 'nextSortOrder' | 'isInTour'
>;
type Writes = Omit<MediaRepository, keyof Reads>;

const reads = (executor: () => Executor): Reads => ({
  newId: async () => {
    const { rows } = await executor().execute<{ id: string }>(sql`select uuidv7() as id`);
    const [row] = rows;
    if (row === undefined) throw new Error('No id from the database');
    return row.id;
  },
  findById: async (id) => {
    const [row] = await executor()
      .select()
      .from(media)
      .where(and(eq(media.id, id), sql`${media.listingId} is not null`));
    return row === undefined ? null : toMedia(row);
  },
  listByListing: async (listingId) => {
    const rows = await executor()
      .select()
      .from(media)
      .where(eq(media.listingId, listingId))
      .orderBy(KIND_ORDER, asc(media.sortOrder), asc(media.id));
    return rows.map(toMedia);
  },
  countActive: async (listingId, kind) =>
    executor().$count(media, and(ofListing(listingId, kind), ne(media.status, 'failed'))),
  nextSortOrder: async (listingId, kind) => {
    const [row] = await executor()
      .select({ next: sql<number>`coalesce(max(${media.sortOrder}) + 1, 0)::int` })
      .from(media)
      .where(ofListing(listingId, kind));
    return row?.next ?? 0;
  },
  isInTour: async (id) => {
    const inDraft = executor()
      .select({ one: sql`1` })
      .from(tourScenes)
      .where(eq(tourScenes.mediaId, id));
    const published = sql`${tours.published} @> ${JSON.stringify({ scenes: [{ mediaId: id }] })}::jsonb`;
    const shown = executor()
      .select({ one: sql`1` })
      .from(tours)
      .innerJoin(media, eq(media.listingId, tours.listingId))
      .where(and(eq(media.id, id), published));
    const { rows } = await executor().execute<{ used: boolean }>(
      sql`select exists ${inDraft} or exists ${shown} as used`,
    );
    return rows[0]?.used ?? false;
  },
});

const writes = (executor: () => Executor): Writes => ({
  insert: async (created) => {
    const [row] = await executor()
      .insert(media)
      .values({ ...created, status: 'uploading' })
      .returning();
    if (row === undefined) throw new Error('The media row was not written');
    return toMedia(row);
  },
  changeStatus: async (id, from, change) => {
    const [row] = await executor()
      .update(media)
      .set({ ...columnsOf(change), updatedAt: sql`now()` })
      .where(and(eq(media.id, id), eq(media.status, from)))
      .returning();
    return row === undefined ? null : toMedia(row);
  },
  setPhotoOrder: async (listingId, photoIds) => {
    if (photoIds.length === 0) return;
    const order = sql.join(
      photoIds.map((id, index) => sql`when ${id}::uuid then ${index}::int`),
      sql` `,
    );
    await executor()
      .update(media)
      .set({ sortOrder: sql`case ${media.id} ${order} end`, updatedAt: sql`now()` })
      .where(and(ofListing(listingId, 'photo'), inArray(media.id, [...photoIds])));
  },
  remove: async (id) => {
    await executor().delete(media).where(eq(media.id, id));
  },
  findAbandoned: async (before, limit) => {
    const rows = await executor()
      .select()
      .from(media)
      .where(
        and(
          eq(media.status, 'uploading'),
          lt(media.createdAt, before),
          sql`${media.listingId} is not null`,
        ),
      )
      .orderBy(asc(media.createdAt))
      .limit(limit);
    return rows.map(toMedia);
  },
});

/** Files of houses in Postgres, on the open transaction. Submission files are not its business. */
export const createDrizzleMediaRepository = (executor: () => Executor): MediaRepository => ({
  ...reads(executor),
  ...writes(executor),
});
