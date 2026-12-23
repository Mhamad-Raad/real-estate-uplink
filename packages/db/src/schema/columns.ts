import type { I18nText } from '@uplink/contracts';
import { sql } from 'drizzle-orm';
import { customType, integer, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { parsePointHex } from './ewkb.ts';

/** Text in every language; Kurdish is always there (contracts `I18nText`). */
export type LocalizedText = I18nText;

export type GeoPoint = { readonly lng: number; readonly lat: number };

/** Time-ordered ids: new rows land at the end of the index (PostgreSQL 18). */
export const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`);

/** Every time is stored as `timestamptz` (UTC on the wire). */
export const at = () => timestamp({ withTimezone: true, mode: 'date' });

export const timestamps = () => ({
  createdAt: at().notNull().defaultNow(),
  updatedAt: at().notNull().defaultNow(),
});

/** Optimistic concurrency: staff writes send the version they read. */
export const version = () => integer().notNull().default(1);

/** E.164, for example `+9647501234567`; phones are normalised before they are saved. */
export const E164 = '^\\+[1-9][0-9]{7,14}$';

/**
 * Column names are written out: the snake_case setting would split the digits (`title_i_18n`).
 * Name them `<field>_i18n`.
 */
export const localized = (name: `${string}_i18n`) => jsonb(name).$type<LocalizedText>();

/** A WGS 84 point stored as `geography(Point, 4326)`. */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType: () => 'geography(Point, 4326)',
  toDriver: ({ lng, lat }) => `SRID=4326;POINT(${String(lng)} ${String(lat)})`,
  fromDriver: (value) => parsePointHex(value),
});

/**
 * A WGS 84 polygon stored as `geography(Polygon, 4326)`. Written and read as text (EWKT in, EWKB
 * hex out); queries that need the shape use PostGIS functions such as `ST_AsGeoJSON`.
 */
export const geographyPolygon = customType<{ data: string; driverData: string }>({
  dataType: () => 'geography(Polygon, 4326)',
});
