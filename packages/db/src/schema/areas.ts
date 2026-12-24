import { sql } from 'drizzle-orm';
import type { MapView } from '@uplink/contracts';
import { type AnyPgColumn, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import {
  at,
  geographyPoint,
  geographyPolygon,
  id,
  localized,
  timestamps,
  version,
} from './columns.ts';
import { areaKind } from './enums.ts';

export const areas = pgTable(
  'areas',
  {
    id: id(),
    parentId: uuid().references((): AnyPgColumn => areas.id, { onDelete: 'restrict' }),
    kind: areaKind().notNull(),
    nameI18n: localized('name_i18n').notNull(),
    aliases: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    searchText: text().notNull().default(''),
    boundary: geographyPolygon(),
    centroid: geographyPoint(),
    // Cities only: where the map opens for this city.
    mapView: jsonb().$type<MapView>(),
    // Archived areas stay on the houses that use them; customers and pickers no longer see them.
    archivedAt: at(),
    version: version(),
    ...timestamps(),
  },
  (t) => [
    index().on(t.parentId),
    index().on(t.kind),
    index('areas_search_text_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    index('areas_boundary_gist_idx').using('gist', t.boundary),
  ],
);
