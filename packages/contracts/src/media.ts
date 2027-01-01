import { z } from 'zod';
import { idSchema, instantSchema, versionSchema } from './shared/ids.ts';
import { ROOM_PACK_CONTENT_TYPE } from './tour/room-pack.ts';

/** What a file of a house is: a photo, a 360° room, or a private document (owner agreement). */
export const mediaKindSchema = z.enum(['photo', 'panorama', 'document']);

/**
 * Where a file is on its way: being sent, being checked and re-encoded by the worker, ready to
 * show, or failed (see `mediaFailureSchema`).
 */
export const mediaStatusSchema = z.enum(['uploading', 'processing', 'ready', 'failed']);

/**
 * Why a file failed. Only `processing_failed` (the worker kept failing, for example storage was
 * down) can be tried again; the others are about the file itself.
 */
export const mediaFailureSchema = z.enum([
  'type_not_allowed',
  'upload_incomplete',
  'image_unreadable',
  'image_too_large',
  'not_panorama',
  'panorama_too_small',
  'processing_failed',
]);

/** The file types each kind takes. The worker checks the real type by its first bytes. */
export const MEDIA_TYPES = {
  photo: ['image/jpeg', 'image/png', 'image/webp'],
  panorama: ['image/jpeg', 'image/png', 'image/webp'],
  document: ['application/pdf', 'image/jpeg', 'image/png'],
} as const;

/** The largest file of each kind, in bytes. */
export const MEDIA_MAX_BYTES = {
  photo: 40 * 1024 * 1024,
  panorama: 80 * 1024 * 1024,
  document: 20 * 1024 * 1024,
} as const;

/** The agreement in use and the earlier ones of a house, until staff remove those. */
export const DOCUMENTS_PER_LISTING = 10;

/**
 * Every rule the API names in `details.rule` when it refuses a write on a file with
 * `VALIDATION_FAILED`.
 */
export const mediaRuleCodes = [
  'type_not_allowed',
  'file_too_large',
  'too_many_files',
  'listing_archived',
  'not_uploading',
  'upload_expired',
  'upload_incomplete',
  'not_retryable',
  'agreement_in_use',
  'panorama_in_tour',
  'photos_below_minimum',
  'photo_order_incomplete',
  'not_a_document',
] as const;
export type MediaRuleCode = (typeof mediaRuleCodes)[number];

export const mediaContentTypeSchema = z.enum([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  ROOM_PACK_CONTENT_TYPE,
]);

/** What a member may say they send. Room packs only go up through a tour import. */
export const sentContentTypeSchema = mediaContentTypeSchema.exclude([ROOM_PACK_CONTENT_TYPE]);

/** Staff start sending a photo or a 360° room of a house. */
export const startMediaUploadRequestSchema = z.strictObject({
  kind: z.enum(['photo', 'panorama']),
  contentType: sentContentTypeSchema,
  bytes: z.int().min(1).max(MEDIA_MAX_BYTES.panorama),
});

/** Staff start sending the owner's signed agreement of a house. It stays private. */
export const startAgreementUploadRequestSchema = z.strictObject({
  contentType: sentContentTypeSchema,
  bytes: z.int().min(1).max(MEDIA_MAX_BYTES.document),
});

/** Writes on one file that need nothing but its id (finish sending, try again). */
export const mediaActionRequestSchema = z.strictObject({});

/** One size of a public file, smallest first. */
export const staffMediaVariantSchema = z.strictObject({
  width: z.int().min(1).max(32_768),
  url: z.url().max(512),
});

/** A file of a house as staff see it, whatever its status. */
export const staffMediaSchema = z.strictObject({
  id: idSchema,
  listingId: idSchema,
  kind: mediaKindSchema,
  status: mediaStatusSchema,
  failure: mediaFailureSchema.nullable(),
  /** Null only for sample files, which were never uploaded. */
  contentType: mediaContentTypeSchema.nullable(),
  bytes: z.int().min(1).nullable(),
  width: z.int().min(1).nullable(),
  height: z.int().min(1).nullable(),
  sortOrder: z.int().min(0),
  /** A tiny blurred preview (thumbhash) of a ready photo. */
  placeholder: z.string().max(64).nullable(),
  /** Public sizes of a ready photo or room; always empty for documents, which are private. */
  variants: z.array(staffMediaVariantSchema).max(8),
  createdAt: instantSchema,
  updatedAt: instantSchema,
});

const uploadPartLinkSchema = z.strictObject({
  number: z.int().min(1).max(10_000),
  url: z.url(),
});

/** Where to send each part of the file, straight to storage. The links last 15 minutes. */
export const mediaUploadSchema = z.strictObject({
  media: staffMediaSchema,
  /** Every part is this size, except the last, which holds the rest. */
  partSize: z.int().min(1),
  parts: z.array(uploadPartLinkSchema).min(1).max(10_000),
  expiresAt: instantSchema,
});

/**
 * New links for the parts the storage does not have yet, when the first ones ran out. No parts
 * means everything is sent and the upload can be finished.
 */
export const mediaUploadLinksSchema = z.strictObject({
  partSize: mediaUploadSchema.shape.partSize,
  parts: z.array(uploadPartLinkSchema).max(10_000),
  expiresAt: instantSchema,
});

/** The photos of a house in their new order, and the house version after the change. */
export const photoOrderSchema = z.strictObject({
  listingId: idSchema,
  version: versionSchema,
  photos: z.array(staffMediaSchema),
});

/** A short-lived link to a private document. */
export const documentLinkSchema = z.strictObject({
  url: z.url(),
  expiresAt: instantSchema,
});

export type MediaKind = z.infer<typeof mediaKindSchema>;
export type MediaStatus = z.infer<typeof mediaStatusSchema>;
export type MediaFailure = z.infer<typeof mediaFailureSchema>;
export type MediaContentType = z.infer<typeof mediaContentTypeSchema>;
export type SentContentType = z.infer<typeof sentContentTypeSchema>;
export type StartMediaUploadRequest = z.infer<typeof startMediaUploadRequestSchema>;
export type StartAgreementUploadRequest = z.infer<typeof startAgreementUploadRequestSchema>;
export type StaffMedia = z.infer<typeof staffMediaSchema>;
export type MediaUpload = z.infer<typeof mediaUploadSchema>;
export type MediaUploadLinks = z.infer<typeof mediaUploadLinksSchema>;
export type PhotoOrder = z.infer<typeof photoOrderSchema>;
export type DocumentLink = z.infer<typeof documentLinkSchema>;
