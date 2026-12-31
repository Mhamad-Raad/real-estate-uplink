import { z } from 'zod';
import { mediaFailureSchema } from '../media.ts';
import { idSchema, instantSchema } from '../shared/ids.ts';
import { i18nLineSchema, localeSchema } from '../shared/text.ts';
import { ROOM_PACK_MAX_BYTES, ROOM_PACK_MAX_FILES } from './room-pack.ts';
import { TOUR_LIMITS } from './tour.ts';

/** The longest `pano.xml` the API reads; a tour of 25 rooms has about 65 KB. */
export const PANO_XML_MAX_BYTES = 2 * 1024 * 1024;

/** The largest body of the one route that takes it: the text again as JSON, with its escapes. */
export const TOUR_IMPORT_MAX_BODY_BYTES = 3 * 1024 * 1024;

/**
 * The largest body of a tour save. Far above a real tour (25 rooms are about 40 KB), and above what
 * other writes may send.
 */
export const TOUR_SAVE_MAX_BODY_BYTES = 1024 * 1024;

/** Tile files one import may ask for, all rooms together; a tour of 25 rooms has about 3,000. */
export const TOUR_IMPORT_MAX_FILES = 20_000;

/** Every rule the API names in `details.rule` when it refuses a tour write (`VALIDATION_FAILED`). */
export const tourRuleCodes = [
  /** `pano.xml` is not a Pano2VR tour we can read. */
  'pano_xml_invalid',
  'too_many_rooms',
  /** A room has more doors than a tour may hold. */
  'too_many_doors',
  /** A room or the whole tour has more tile files than one import takes. */
  'too_many_files',
  'listing_archived',
  /** The house has another folder's import under way: go on with that one, or cancel it first. */
  'import_running',
  /** The import finished, was cancelled or ran out of time. */
  'import_ended',
  /** The room's file arrived already and is being worked on or done. */
  'room_already_sent',
  /** A save names a room the tour does not have. */
  'room_unknown',
  /** A tour that cannot be walked (no door to a room, a door to nowhere) is not published. */
  'tour_not_walkable',
] as const;
export type TourRuleCode = (typeof tourRuleCodes)[number];

/**
 * An import takes its rooms (`running`) until every one is ready; then the tour's draft is built and
 * it is `finished`. `expired`: nothing arrived for a day.
 */
export const tourImportStatusSchema = z.enum(['running', 'finished', 'cancelled', 'expired']);

/** `waiting`: its file has not been sent, or the sending was left unfinished. */
export const tourImportRoomStatusSchema = z.enum([
  'waiting',
  'uploading',
  'processing',
  'ready',
  'failed',
]);

/** Staff picked a Pano2VR output folder: the text of its `pano.xml`, which the API alone reads. */
export const startTourImportRequestSchema = z.strictObject({
  panoXml: z.string().min(1).max(PANO_XML_MAX_BYTES),
});

export const tourImportRoomSchema = z.strictObject({
  id: idSchema,
  name: i18nLineSchema(TOUR_LIMITS.nameLength),
  status: tourImportRoomStatusSchema,
  /**
   * Set when `failed`. After `processing_failed` the worker can try the same file again
   * (`/media/{mediaId}/retry`); after any other, or to be sure, the room is sent again.
   */
  failure: mediaFailureSchema.nullable(),
  /** The room's file, once its sending began. Sending the room again makes a new one. */
  mediaId: idSchema.nullable(),
});

/** The one import of a house: under way, or how the last one ended. */
export const tourImportSchema = z.strictObject({
  id: idSchema,
  listingId: idSchema,
  status: tourImportStatusSchema,
  /** In tour order. Empty once the import ended: the tour has the rooms then. */
  rooms: z.array(tourImportRoomSchema).max(TOUR_LIMITS.scenes),
  startedAt: instantSchema,
  updatedAt: instantSchema,
});

/** A path below the picked folder: plain names and single slashes, never a way out of it. */
export const tourFilePathSchema = z
  .string()
  .max(200)
  .regex(/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/);

/**
 * What to send: for each room its files, in the order they go into the room pack. Starting again
 * with the same `pano.xml` while its import runs answers the plan as it stands.
 */
export const tourImportPlanSchema = z.strictObject({
  import: tourImportSchema,
  files: z
    .array(
      z.strictObject({
        roomId: idSchema,
        paths: z.array(tourFilePathSchema).min(1).max(ROOM_PACK_MAX_FILES),
      }),
    )
    .max(TOUR_LIMITS.scenes),
});

/** Staff start sending one room as a room pack of this size; also to send a room again. */
export const startTourRoomUploadRequestSchema = z.strictObject({
  bytes: z.int().min(1).max(ROOM_PACK_MAX_BYTES),
});

/** Writes that need nothing but the ids in their address. */
export const tourImportActionRequestSchema = z.strictObject({});

/** The public tour is asked for in one language. */
export const publicTourQuerySchema = z.strictObject({ locale: localeSchema });

export type TourImportStatus = z.infer<typeof tourImportStatusSchema>;
export type TourImportRoomStatus = z.infer<typeof tourImportRoomStatusSchema>;
export type StartTourImportRequest = z.infer<typeof startTourImportRequestSchema>;
export type TourImportRoom = z.infer<typeof tourImportRoomSchema>;
export type TourImport = z.infer<typeof tourImportSchema>;
export type TourImportPlan = z.infer<typeof tourImportPlanSchema>;
export type StartTourRoomUploadRequest = z.infer<typeof startTourRoomUploadRequestSchema>;
