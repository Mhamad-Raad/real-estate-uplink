import { sql } from 'drizzle-orm';
import type { SavedFilter } from '@uplink/contracts';
import { boolean, index, integer, jsonb, pgTable, smallint, uuid } from 'drizzle-orm/pg-core';
import { areas } from './areas.ts';
import { id, localized, timestamps, version } from './columns.ts';
import { homeSectionLayout, homeSectionType } from './enums.ts';

export const homeSections = pgTable(
  'home_sections',
  {
    id: id(),
    type: homeSectionType().notNull(),
    layout: homeSectionLayout().notNull().default('carousel'),
    titleI18n: localized('title_i18n').notNull(),
    // The city it shows on; null shows it on every city.
    cityId: uuid().references(() => areas.id, { onDelete: 'cascade' }),
    filter: jsonb().$type<SavedFilter>(),
    itemIds: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    sortOrder: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    maxItems: smallint().notNull().default(10),
    version: version(),
    ...timestamps(),
  },
  (t) => [index().on(t.cityId, t.sortOrder)],
);
