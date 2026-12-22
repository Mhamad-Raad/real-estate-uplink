import { z } from 'zod';

/** Database ids are UUIDs. */
export const idSchema = z.uuid();

/** The code customers see and say on the phone, as in UPL-0123. */
export const listingCodeSchema = z.string().regex(/^UPL-\d{4,6}$/);

/** The reference an owner gets after sending their house, as in SUB-0042. */
export const submissionReferenceSchema = z.string().regex(/^SUB-\d{4,6}$/);

/** Optimistic concurrency: staff writes send the version they read; a newer one is a conflict. */
export const versionSchema = z.int().min(1);

/** Every point in time is UTC, written as an ISO 8601 string ending in Z. */
export const instantSchema = z.iso.datetime();

/** A key the app makes per write, so a retried request is stored once. */
export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

export type Id = z.infer<typeof idSchema>;
export type ListingCode = z.infer<typeof listingCodeSchema>;
export type SubmissionReference = z.infer<typeof submissionReferenceSchema>;
export type Instant = z.infer<typeof instantSchema>;
