import { sql } from 'drizzle-orm';
import { customType, integer, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';
import { parsePointHex } from './ewkb.ts';

/** Text per locale, for example `{ ckb: '…', ar: '…', en: '…' }`. Shapes are checked in contracts. */
export type LocalizedText = Partial<Record<'ckb' | 'ar' | 'en', string>>;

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

export const localized = () => jsonb().$type<LocalizedText>();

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
