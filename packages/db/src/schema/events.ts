import { bigint, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { at } from './columns.ts';
import { eventType } from './enums.ts';
import { listings } from './listings.ts';

/**
 * App events for the hot score. One row per type, listing, install and hour: `hour` is the start
 * of the hour in UTC, set by the API, so a repeat in the same hour is a no-op.
 */
export const events = pgTable(
  'events',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    type: eventType().notNull(),
    listingId: uuid()
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    installId: text().notNull(),
    hour: at().notNull(),
    createdAt: at().notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('events_once_per_hour_idx').on(t.type, t.listingId, t.installId, t.hour),
    index().on(t.listingId, t.createdAt),
  ],
);
