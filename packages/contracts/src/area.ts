import { z } from 'zod';
import { areaKindSchema } from './shared/enums.ts';
import { bboxSchema, pointSchema } from './shared/geo.ts';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { i18nLineSchema, lineSchema } from './shared/text.ts';

export const AREA_NAME_LENGTH = 80;
export const MAX_AREA_ALIASES = 20;

/** A governorate, a city or a neighbourhood; each one sits inside its parent. */
export const areaSchema = z.strictObject({
  id: idSchema,
  parentId: idSchema.nullable(),
  kind: areaKindSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  centroid: pointSchema.nullable(),
});

const areaWriteShape = {
  parentId: idSchema.nullable(),
  kind: areaKindSchema,
  name: i18nLineSchema(AREA_NAME_LENGTH),
  /** Other spellings people search for, such as "Salim St" for شەقامی سالم. */
  aliases: z.array(lineSchema(AREA_NAME_LENGTH)).max(MAX_AREA_ALIASES),
  centroid: pointSchema.nullable(),
};

export const areaWriteSchema = z.strictObject(areaWriteShape);

export const staffAreaSchema = z.strictObject({
  ...areaWriteShape,
  id: idSchema,
  version: versionSchema,
  updatedAt: instantSchema,
});

/** A new area has no version yet. */
export const saveAreaRequestSchema = z.strictObject({
  version: versionSchema.optional(),
  area: areaWriteSchema,
});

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
export type SaveAreaRequest = z.infer<typeof saveAreaRequestSchema>;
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
