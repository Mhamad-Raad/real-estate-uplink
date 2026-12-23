import type { SceneTiles } from '@uplink/contracts';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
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
import { at, id, localized, timestamps, version } from './columns.ts';
import { tourStatus } from './enums.ts';
import { listings } from './listings.ts';
import { media } from './media.ts';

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
    publishedAt: at(),
    ...timestamps(),
  },
  (t) => [uniqueIndex().on(t.listingId), index().on(t.startSceneId)],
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
    floor: smallint(),
    sortOrder: integer().notNull().default(0),
    initialYaw: doublePrecision().notNull().default(0),
    initialPitch: doublePrecision().notNull().default(0),
    tiles: jsonb().$type<SceneTiles>(),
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
