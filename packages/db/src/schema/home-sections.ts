import { sql } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, smallint, uuid } from 'drizzle-orm/pg-core';
import { id, localized, timestamps, version } from './columns.ts';
import { homeSectionType } from './enums.ts';

/** A saved listing filter; the shape is checked in contracts. */
export type SectionFilter = Record<string, unknown>;

export const homeSections = pgTable('home_sections', {
  id: id(),
  type: homeSectionType().notNull(),
  titleI18n: localized('title_i18n').notNull(),
  filter: jsonb().$type<SectionFilter>(),
  itemIds: uuid()
    .array()
    .notNull()
    .default(sql`'{}'::uuid[]`),
  sortOrder: integer().notNull().default(0),
  isActive: boolean().notNull().default(true),
  maxItems: smallint().notNull().default(10),
  version: version(),
  ...timestamps(),
});
