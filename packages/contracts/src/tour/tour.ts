import { z } from 'zod';
import { tourGraphProblems } from './tour-graph.ts';

const TWO_PI = 2 * Math.PI;
const isPowerOfTwo = (value: number) => Number.isInteger(Math.log2(value));

export const sceneIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
/** Ids are short, lower case and URL safe, for scenes and info points alike. */
export const tourItemIdSchema = sceneIdSchema;
const nameSchema = z.string().trim().min(1).max(80);
// The API serves https; plain http is for test servers on this computer.
const mediaUrlSchema = z.url({ protocol: /^https?$/ });

/** A direction on the sphere in radians. Yaw turns from the panorama's centre, pitch looks up. */
export const viewDirectionSchema = z.object({
  yaw: z.number().min(0).max(TWO_PI),
  pitch: z
    .number()
    .min(-Math.PI / 2)
    .max(Math.PI / 2),
});

/** One size of a panorama cut into equal tiles. The height is always half the width. */
export const tileLevelSchema = z
  .object({
    width: z.int().min(512).max(32_768),
    cols: z.int().min(1).max(128),
    rows: z.int().min(1).max(64),
  })
  .refine(({ cols, rows }) => isPowerOfTwo(cols) && isPowerOfTwo(rows), {
    error: 'Columns and rows must be powers of two.',
  })
  .refine(({ width, cols, rows }) => width % cols === 0 && (width / 2) % rows === 0, {
    error: 'The panorama must split into whole tiles.',
  });

/** Where a scene's images are: a small base image shown at once, and tiles per level. */
export const sceneTilesSchema = z.object({
  baseUrl: mediaUrlSchema,
  tilesUrl: mediaUrlSchema,
  levels: z
    .array(tileLevelSchema)
    .min(1)
    .max(4)
    .refine(
      (levels) => levels.every((level, i) => i === 0 || level.width > (levels[i - 1]?.width ?? 0)),
      {
        error: 'Levels go from the smallest width to the largest.',
      },
    ),
});

export const tourLinkSchema = viewDirectionSchema.extend({ to: sceneIdSchema });

export const tourHotspotSchema = viewDirectionSchema.extend({
  id: tourItemIdSchema,
  title: nameSchema,
});

export const tourSceneSchema = z.object({
  id: sceneIdSchema,
  name: nameSchema,
  initialView: viewDirectionSchema,
  tiles: sceneTilesSchema,
  links: z.array(tourLinkSchema).max(12),
  hotspots: z.array(tourHotspotSchema).max(30),
});

/** A published tour as the viewer gets it, with names already in the customer's language. */
export const tourSchema = z
  .object({
    startSceneId: sceneIdSchema,
    scenes: z.array(tourSceneSchema).min(1).max(60),
  })
  .superRefine((tour, context) => {
    for (const message of tourGraphProblems(tour)) {
      context.addIssue({ code: 'custom', message, input: tour });
    }
  });

export type ViewDirection = z.infer<typeof viewDirectionSchema>;
export type TileLevel = z.infer<typeof tileLevelSchema>;
export type SceneTiles = z.infer<typeof sceneTilesSchema>;
export type TourLink = z.infer<typeof tourLinkSchema>;
export type TourHotspot = z.infer<typeof tourHotspotSchema>;
export type TourScene = z.infer<typeof tourSceneSchema>;
export type Tour = z.infer<typeof tourSchema>;
