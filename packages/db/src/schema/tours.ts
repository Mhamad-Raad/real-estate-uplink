import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { at, id, localized, type LocalizedText, timestamps, version } from './columns.ts';
import { tourImportStatus, tourStatus } from './enums.ts';
import { listings } from './listings.ts';
import { media, type MediaTiles } from './media.ts';

type Direction = { readonly yaw: number; readonly pitch: number };
/** A door to another room, named by that room's `key`. */
export type TourDoor = Direction & { readonly to: string };

/**
 * What customers walk through, as it was when staff published it: only what the public tour shows,
 * and the storage keys of its images. `mediaId` says which files must stay.
 */
export type PublishedTour = {
  readonly startSceneId: string;
  readonly scenes: readonly {
    readonly id: string;
    readonly mediaId: string;
    readonly name: LocalizedText;
    readonly initialView: Direction;
    readonly baseKey: string;
    readonly tiles: MediaTiles;
    readonly links: readonly TourDoor[];
    readonly hotspots: readonly (Direction & {
      readonly id: string;
      readonly title: LocalizedText;
    })[];
  }[];
};

/**
 * A house's tour. The rows below it (scenes, links, hotspots) are the draft staff work on;
 * `published` is a copy made when they publish, so nothing done to the draft reaches customers.
 */
export const tours = pgTable(
  'tours',
  {
    id: id(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    status: tourStatus().notNull().default('draft'),
    startSceneId: uuid().references((): AnyPgColumn => tourScenes.id, { onDelete: 'set null' }),
    version: version(),
    published: jsonb().$type<PublishedTour>(),
    /** The version that was published; a higher `version` means the draft has moved on. */
    publishedVersion: integer(),
    publishedAt: at(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex().on(t.listingId),
    index().on(t.startSceneId),
    check(
      'tours_published_whole',
      sql`(${t.status} = 'published') = (${t.published} is not null)
        and (${t.published} is null) = (${t.publishedVersion} is null)
        and (${t.published} is null or ${t.publishedAt} is not null)`,
    ),
  ],
);

export const tourScenes = pgTable(
  'tour_scenes',
  {
    id: id(),
    tourId: uuid()
      .notNull()
      .references((): AnyPgColumn => tours.id, { onDelete: 'cascade' }),
    // The id the tour and the app use (`kitchen`), unique within the tour.
    key: text().notNull(),
    mediaId: uuid()
      .notNull()
      .references(() => media.id, { onDelete: 'restrict' }),
    nameI18n: localized('name_i18n').notNull(),
    // Staff wrote the name, so a newer folder keeps it.
    isNameByStaff: boolean().notNull().default(false),
    // The room's id in the Pano2VR folder it came from, to find it again in a newer one. Staff only.
    sourceRoomId: text(),
    floor: smallint().notNull().default(0),
    sortOrder: integer().notNull().default(0),
    initialYaw: doublePrecision().notNull().default(0),
    initialPitch: doublePrecision().notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex().on(t.tourId, t.key),
    index().on(t.tourId, t.sortOrder),
    index().on(t.mediaId),
  ],
);

export const tourLinks = pgTable(
  'tour_links',
  {
    id: id(),
    fromSceneId: uuid()
      .notNull()
      .references(() => tourScenes.id, { onDelete: 'cascade' }),
    toSceneId: uuid()
      .notNull()
      .references(() => tourScenes.id, { onDelete: 'cascade' }),
    yaw: doublePrecision().notNull(),
    pitch: doublePrecision().notNull(),
    labelI18n: localized('label_i18n'),
    targetYaw: doublePrecision(),
  },
  (t) => [
    check('tour_links_not_to_itself', sql`${t.fromSceneId} <> ${t.toSceneId}`),
    index().on(t.fromSceneId),
    index().on(t.toSceneId),
  ],
);

export const tourHotspots = pgTable(
  'tour_hotspots',
  {
    id: id(),
    sceneId: uuid()
      .notNull()
      .references(() => tourScenes.id, { onDelete: 'cascade' }),
    // The id the app uses (`oven`), unique within the scene.
    key: text().notNull(),
    yaw: doublePrecision().notNull(),
    pitch: doublePrecision().notNull(),
    titleI18n: localized('title_i18n').notNull(),
    bodyI18n: localized('body_i18n'),
    icon: text(),
  },
  (t) => [uniqueIndex().on(t.sceneId, t.key)],
);

/**
 * The one import of a house: the Pano2VR folder staff are sending, or how the last one ended. A new
 * one takes the place of one that ended.
 */
export const tourImports = pgTable(
  'tour_imports',
  {
    id: id(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    status: tourImportStatus().notNull().default('running'),
    // SHA-256 of the folder's `pano.xml`: only the same folder goes on with a running import.
    folderHash: text().notNull(),
    startSceneKey: text().notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex().on(t.listingId),
    // Imports nothing arrives for, for the job that ends them.
    index('tour_imports_running_idx')
      .on(t.updatedAt)
      .where(sql`status = 'running'`),
  ],
);

/** The rooms of a running import, as read from `pano.xml`. They go when the import ends. */
export const tourImportRooms = pgTable(
  'tour_import_rooms',
  {
    id: id(),
    importId: uuid()
      .notNull()
      .references(() => tourImports.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    sortOrder: integer().notNull(),
    sourceRoomId: text().notNull(),
    nameI18n: localized('name_i18n').notNull(),
    // The room's file, once its sending began; empty again when that is abandoned.
    mediaId: uuid().references(() => media.id, { onDelete: 'set null' }),
    // How its tiles go together into the faces of a cube, for the worker.
    faceSize: integer().notNull(),
    tileSize: integer().notNull(),
    overlap: integer().notNull(),
    initialYaw: doublePrecision().notNull(),
    initialPitch: doublePrecision().notNull(),
    links: jsonb().$type<readonly TourDoor[]>().notNull(),
  },
  (t) => [uniqueIndex().on(t.importId, t.key), uniqueIndex().on(t.mediaId)],
);
