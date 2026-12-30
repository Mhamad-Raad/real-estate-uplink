import { z } from 'zod';
import { type AreaKind, areaKindSchema } from './shared/enums.ts';
import { bboxSchema, pointSchema } from './shared/geo.ts';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { i18nLineSchema, lineSchema, type I18nText } from './shared/text.ts';

export const AREA_NAME_LENGTH = 80;
export const MAX_AREA_ALIASES = 20;

/**
 * The kind each area sits in; a governorate sits in nothing. The API domain enforces it; the
 * sample API and the Areas screen read it here.
 */
export const AREA_PARENT_KIND: Readonly<Record<AreaKind, AreaKind | null>> = {
  governorate: null,
  city: 'governorate',
  neighborhood: 'city',
};

/** The kind that goes inside this one; null when nothing does. */
export const childAreaKind = (kind: AreaKind): AreaKind | null =>
  areaKindSchema.options.find((child) => AREA_PARENT_KIND[child] === kind) ?? null;

/** A governorate, a city or a neighbourhood; each one sits inside its parent. */
export const areaSchema = z.strictObject({
  id: idSchema,
  parentId: idSchema.nullable(),
  kind: areaKindSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  centroid: pointSchema.nullable(),
});

/** Where the map opens for a city: its zoom and the box the map stays in. */
export const mapViewSchema = z.strictObject({
  zoom: z.number().min(1).max(20),
  bounds: bboxSchema,
});

const areaWriteShape = {
  parentId: idSchema.nullable(),
  kind: areaKindSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  /** Other spellings people search for, such as "Salim St" for شەقامی سالم. */
  aliases: z.array(lineSchema(AREA_NAME_LENGTH)).max(MAX_AREA_ALIASES),
  centroid: pointSchema.nullable(),
  /** Cities only. A city needs it, and a centroid, before it can be offered in the app. */
  mapView: mapViewSchema.nullable(),
};

export const areaWriteSchema = z.strictObject(areaWriteShape);

export const staffAreaSchema = z.strictObject({
  ...areaWriteShape,
  id: idSchema,
  /** Archived areas stay on the houses that use them, but customers and pickers no longer see them. */
  archivedAt: instantSchema.nullable(),
  version: versionSchema,
  updatedAt: instantSchema,
});

/** `POST /v1/staff/areas`. */
export const createAreaRequestSchema = z.strictObject({ area: areaWriteSchema });

/** `PUT /v1/staff/areas/{id}`: the version that was read is required. */
export const updateAreaRequestSchema = z.strictObject({
  version: versionSchema,
  area: areaWriteSchema,
});

/** `POST /v1/staff/areas/{id}/archive`: archive an area, or bring it back. */
export const archiveAreaRequestSchema = z.strictObject({
  version: versionSchema,
  archived: z.boolean(),
});

/** Every rule the API names in `details.rule` when it refuses an area write with `VALIDATION_FAILED`. */
export const areaRuleCodes = [
  'parent_missing',
  'parent_kind',
  'parent_archived',
  'map_view_city_only',
  'center_outside_map',
  'kind_locked',
  'parent_locked',
  'has_active_children',
  'offered_city',
] as const;
export type AreaRuleCode = (typeof areaRuleCodes)[number];

/** The Areas screen: everything, or one city with its neighbourhoods. */
export const staffAreaQuerySchema = z.strictObject({
  cityId: idSchema.optional(),
});

/**
 * `GET /v1/public/areas`: the active neighbourhoods of a city on offer, and the city itself.
 * Not strict: an older or newer app may send other parameters, which are ignored.
 */
export const publicAreaQuerySchema = z.object({ cityId: idSchema });

/** A city as the app gets it, to centre the map and keep it in reach. */
export const citySchema = z.strictObject({
  id: idSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  center: pointSchema,
  zoom: z.number().min(1).max(20),
  bounds: bboxSchema,
});

export type Area = z.infer<typeof areaSchema>;
export type StaffArea = z.infer<typeof staffAreaSchema>;
export type AreaWrite = z.infer<typeof areaWriteSchema>;
export type CreateAreaRequest = z.infer<typeof createAreaRequestSchema>;
export type UpdateAreaRequest = z.infer<typeof updateAreaRequestSchema>;
export type ArchiveAreaRequest = z.infer<typeof archiveAreaRequestSchema>;
export type StaffAreaQuery = z.infer<typeof staffAreaQuerySchema>;
export type PublicAreaQuery = z.infer<typeof publicAreaQuerySchema>;
export type MapView = z.infer<typeof mapViewSchema>;
export type City = z.infer<typeof citySchema>;

type AreaLink = Pick<Area, 'id' | 'parentId' | 'kind'>;

/** The city an area lies in, walking up its parents; the city itself for a city. */
export const cityIdOf = (
  areaId: string,
  areas: ReadonlyMap<string, AreaLink>,
): string | undefined => {
  const seen = new Set<string>();
  for (let area = areas.get(areaId); area && !seen.has(area.id);) {
    if (area.kind === 'city') return area.id;
    seen.add(area.id);
    area = area.parentId === null ? undefined : areas.get(area.parentId);
  }
  return undefined;
};

/** The words an area is found by: its names in every language and its other spellings. */
export const areaSearchWords = (area: {
  readonly name: I18nText;
  readonly aliases: readonly string[];
}): string =>
  [area.name.ckb, area.name.ar, area.name.en, ...area.aliases]
    .filter((text) => text !== undefined)
    .join(' ');
