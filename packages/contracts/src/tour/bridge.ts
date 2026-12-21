import { z } from 'zod';
import { sceneIdSchema, tourItemIdSchema, tourSchema } from './tour.ts';

/** A tour with 60 scenes is about 40 KB, so anything far larger is not ours. */
export const MAX_BRIDGE_MESSAGE_LENGTH = 256_000;

export const viewerOptionsSchema = z.object({
  /** Starts with the smaller tiles, as after a memory warning. */
  lowMemory: z.boolean(),
  /** Switches rooms with a crossfade only, without turning the view. */
  reduceMotion: z.boolean(),
});

/** From the app to the viewer. */
export const tourCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('load'),
    tour: tourSchema,
    sceneId: sceneIdSchema.optional(),
    options: viewerOptionsSchema,
  }),
  z.object({ type: z.literal('goToScene'), sceneId: sceneIdSchema }),
  z.object({ type: z.literal('memoryWarning') }),
]);

export const tourErrorCodeSchema = z.enum(['noWebgl', 'panorama', 'message', 'viewer']);

/** From the viewer to the app. */
export const tourEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('sceneChanged'), sceneId: sceneIdSchema }),
  z.object({
    type: z.literal('hotspotTapped'),
    sceneId: sceneIdSchema,
    hotspotId: tourItemIdSchema,
  }),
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
