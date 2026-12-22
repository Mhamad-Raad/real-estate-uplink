import { jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { at, version } from './columns.ts';
import { staff } from './staff.ts';

/** Contact numbers, minimum app versions, the exchange rate and feature flags, by key. */
export const settings = pgTable('settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  version: version(),
  updatedAt: at().notNull().defaultNow(),
  updatedBy: uuid().references(() => staff.id, { onDelete: 'set null' }),
});
