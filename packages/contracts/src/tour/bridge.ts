import { z } from 'zod';
import { localeSchema } from '../shared/text.ts';
import {
  mediaUrlSchema,
  sceneIdSchema,
  TOUR_LIMITS,
  tourItemIdSchema,
  tourSchema,
} from './tour.ts';

// Room for a key with its quotes, colon and comma, or for the brackets around an object.
const KEY = 24;
// The longest a JavaScript number is written, as in -1.2345678901234567e-308.
const NUMBER = 24 + KEY;
const ID = TOUR_LIMITS.idLength + KEY;
// Quotes and backslashes in a name are written as two characters each.
const NAME = 2 * TOUR_LIMITS.nameLength + KEY;
const URL_TEXT = TOUR_LIMITS.urlLength + KEY;
const DIRECTION = 2 * NUMBER + KEY;
const SCENE =
  ID +
  NAME +
  DIRECTION +
  2 * URL_TEXT +
  TOUR_LIMITS.levelsPerScene * (3 * NUMBER + KEY) +
  TOUR_LIMITS.linksPerScene * (DIRECTION + ID) +
  TOUR_LIMITS.hotspotsPerScene * (DIRECTION + ID + NAME) +
  8 * KEY;

/** The longest `load` a valid tour can make, so anything longer is rejected before parsing. */
export const MAX_BRIDGE_MESSAGE_LENGTH = TOUR_LIMITS.scenes * SCENE + 16 * KEY;

/** The languages the viewer page is told about: the app languages. */
export const viewerLocaleSchema = localeSchema;

export const viewerOptionsSchema = z.object({
  /** Starts with the smaller tiles, as after a memory warning. */
  lowMemory: z.boolean(),
  /** Switches rooms with a crossfade only, without turning the view. */
  reduceMotion: z.boolean(),
});

/** The longest image the app may hand the page itself, as a data URL (about 380 KB of JPEG). */
export const LOCAL_FILE_MAX_LENGTH = 512_000;

/**
 * A JPEG as a base64 data URL. Nothing else: no other type, no parameters, no character outside
 * base64, so the page can only ever draw it as a picture.
 */
export const localFileDataSchema = z
  .string()
  .max(LOCAL_FILE_MAX_LENGTH)
  .regex(
    /^data:image\/jpeg;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
    {
      error: 'A local file is a base64 JPEG data URL.',
    },
  );

/** What the page says about following the phone's movement. */
export const gyroscopeStateSchema = z.enum(['on', 'off', 'denied', 'unavailable']);

/** From the app to the viewer. */
export const tourCommandSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('load'),
      tour: tourSchema,
      /** The room to open instead of the start, as after the page was started again. */
      sceneId: sceneIdSchema.optional(),
      locale: viewerLocaleSchema,
      options: viewerOptionsSchema,
    })
    .refine(
      ({ tour, sceneId }) => sceneId === undefined || tour.scenes.some(({ id }) => id === sceneId),
      { error: 'The scene to open is not in the tour.', path: ['sceneId'] },
    ),
  z.object({ type: z.literal('goToScene'), sceneId: sceneIdSchema }),
  z.object({ type: z.literal('memoryWarning') }),
  /**
   * A file the app already has, such as a bundled sample room, for one media URL. Sent before the
   * `load` that uses it; the page then draws it instead of asking the network for that URL.
   */
  z.object({ type: z.literal('localFile'), url: mediaUrlSchema, data: localFileDataSchema }),
  z.object({ type: z.literal('gyroscope'), isOn: z.boolean() }),
]);

/**
 * `contextLost` means the GPU dropped the page's drawing, most often for memory; the app starts the
 * page again with small tiles.
 */
export const tourErrorCodeSchema = z.enum([
  'noWebgl',
  'contextLost',
  'panorama',
  'message',
  'viewer',
]);

/** From the viewer to the app. */
export const tourEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  /**
   * A room is on its way, by a door or because the app asked. Always followed by `sceneChanged`, by
   * another `sceneChanging` that takes its place, or by an `error`.
   */
  z.object({ type: z.literal('sceneChanging'), sceneId: sceneIdSchema }),
  z.object({ type: z.literal('sceneChanged'), sceneId: sceneIdSchema }),
  z.object({
    type: z.literal('hotspotTapped'),
    sceneId: sceneIdSchema,
    hotspotId: tourItemIdSchema,
  }),
  z.object({ type: z.literal('gyroscope'), state: gyroscopeStateSchema }),
  z.object({
    type: z.literal('error'),
    code: tourErrorCodeSchema,
    detail: z.string().max(500).optional(),
  }),
]);

export type ViewerOptions = z.infer<typeof viewerOptionsSchema>;
export type TourCommand = z.infer<typeof tourCommandSchema>;
export type TourEvent = z.infer<typeof tourEventSchema>;
export type TourErrorCode = z.infer<typeof tourErrorCodeSchema>;
export type ViewerLocale = z.infer<typeof viewerLocaleSchema>;
export type GyroscopeState = z.infer<typeof gyroscopeStateSchema>;

export type BridgeResult<T> =
  { readonly ok: true; readonly message: T } | { readonly ok: false; readonly reason: string };

const NOT_JSON = Symbol('not JSON');

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch (error) {
    if (error instanceof SyntaxError) return NOT_JSON;
    throw error;
  }
};

const decode = <T>(schema: z.ZodType<T>, raw: string): BridgeResult<T> => {
  if (raw.length > MAX_BRIDGE_MESSAGE_LENGTH)
    return { ok: false, reason: 'The message is too long.' };
  const value = parseJson(raw);
  if (value === NOT_JSON) return { ok: false, reason: 'The message is not JSON.' };
  const result = schema.safeParse(value);
  return result.success
    ? { ok: true, message: result.data }
    : { ok: false, reason: z.prettifyError(result.error) };
};

export const parseTourCommand = (raw: string) => decode(tourCommandSchema, raw);
export const parseTourEvent = (raw: string) => decode(tourEventSchema, raw);

/** The one way a message crosses the bridge: as JSON text. */
export const encodeTourMessage = (message: TourCommand | TourEvent): string =>
  JSON.stringify(message);
