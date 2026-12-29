import { z } from 'zod';
import { tourGraphProblems } from './tour-graph.ts';

const TWO_PI = 2 * Math.PI;
const isPowerOfTwo = (value: number) => Number.isInteger(Math.log2(value));

/** The longest a tour may be. The bridge's message limit is worked out from these. */
export const TOUR_LIMITS = {
  scenes: 60,
  linksPerScene: 12,
  hotspotsPerScene: 30,
  levelsPerScene: 4,
  idLength: 64,
  nameLength: 80,
  urlLength: 512,
} as const;

export const sceneIdSchema = z
  .string()
  .regex(new RegExp(`^[a-z0-9][a-z0-9-]{0,${String(TOUR_LIMITS.idLength - 1)}}$`));
/** Ids are short, lower case and URL safe, for scenes and info points alike. */
export const tourItemIdSchema = sceneIdSchema;
// Names are shown as text, so control characters and broken surrogate pairs have no place in them.
const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(TOUR_LIMITS.nameLength)
  .regex(/^[^\p{Cc}\p{Cs}]*$/u);

/** Test servers on this computer, as the phone, the simulator and the Android emulator reach it. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '10.0.2.2']);

// Read with a pattern, not `URL`, which React Native implements only in part. The host allows no
// `@`, so a URL with a user name or password does not match.
const MEDIA_URL = /^(https?):\/\/([^/?#@:]+)(:\d{1,5})?(?:\/[^?#]*)?(\?[^#]*)?(#.*)?$/;

type MediaUrlParts = {
  readonly isHttps: boolean;
  readonly host: string;
  readonly origin: string;
  readonly hasExtra: boolean;
};

const mediaUrlParts = (url: string): MediaUrlParts | undefined => {
  const match = MEDIA_URL.exec(url);
  if (!match) return undefined;
  const [, scheme = '', host = '', port = '', query, hash] = match;
  return {
    isHttps: scheme === 'https',
    host,
    origin: `${scheme}://${host}${port}`,
    hasExtra: query !== undefined || hash !== undefined,
  };
};

/**
 * The scheme, host and port of a media URL, as in `https://media.example.com`. Anything that is not
 * an http(s) URL, such as `about:blank`, has none.
 */
export const mediaOrigin = (url: string): string | undefined => mediaUrlParts(url)?.origin;

// The API serves https; plain http is only for test servers on this computer. Media URLs are
// printable ASCII (the API percent-encodes the rest).
export const mediaUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(TOUR_LIMITS.urlLength)
  .regex(/^[!#-[\]-~]+$/, { error: 'Media URLs are printable ASCII without quotes.' })
  .refine((url) => {
    const parts = mediaUrlParts(url);
    return parts !== undefined && (parts.isHttps || LOCAL_HOSTS.has(parts.host));
  }, 'Media URLs use https, except for test servers on this computer, and hold no login.');

// Tile names are added to the folder's path, so a query or hash would be lost.
const tilesFolderSchema = mediaUrlSchema.refine(
  (url) => mediaUrlParts(url)?.hasExtra === false,
  'The tiles folder URL has no query or hash.',
);

/**
 * The one layout of tile files, shared by the viewer, the app and the media worker:
 * `<tilesUrl>/<level>/<col>_<row>.jpg`.
 */
export const tilePath = (level: number, col: number, row: number) =>
  `${String(level)}/${String(col)}_${String(row)}.jpg`;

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
  tilesUrl: tilesFolderSchema,
  levels: z
    .array(tileLevelSchema)
    .min(1)
    .max(TOUR_LIMITS.levelsPerScene)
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
  links: z.array(tourLinkSchema).max(TOUR_LIMITS.linksPerScene),
  hotspots: z.array(tourHotspotSchema).max(TOUR_LIMITS.hotspotsPerScene),
});

/** A published tour as the viewer gets it, with names already in the customer's language. */
export const tourSchema = z
  .object({
    startSceneId: sceneIdSchema,
    scenes: z.array(tourSceneSchema).min(1).max(TOUR_LIMITS.scenes),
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
