import { idSchema } from '@uplink/contracts';
import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import { type IdempotentAnswers, replaySaved } from '../../../../shared/http/idempotency.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import type { createGetStaffListing, ListingView } from '../../application/read-listings.ts';
import { presentStaffListing } from './listing-presenters.ts';

/** A house as the actor may see it, with its version as the ETag. */
export const answerWith =
  (mediaUrl: MediaUrl) => (c: Context<AppEnv>, view: ListingView, status: 200 | 201) => {
    c.header('ETag', `"${String(view.listing.version)}"`);
    return c.json(presentStaffListing(view, mediaUrl), status);
  };

const createdSchema = z.object({ id: idSchema });
const keptSchema = z.strictObject({ listingId: idSchema });

/**
 * A new house's saved answer keeps only its id: the house as created holds the owner, which the
 * retry's sender may no longer be allowed to see. A replay reads the house again as they see it
 * now. Refusals hold nothing private and are kept whole.
 */
export const createListingAnswers = (
  getListing: ReturnType<typeof createGetStaffListing>,
  mediaUrl: MediaUrl,
): IdempotentAnswers => ({
  keep: (answer) =>
    answer.status === 201
      ? { status: 201, body: { listingId: createdSchema.parse(answer.body).id } }
      : answer,
  replay: async (c, saved) => {
    if (saved.status !== 201) return replaySaved(c, saved);
    const { listingId } = keptSchema.parse(saved.body);
    const view = await getListing(staffContextOf(c), listingId);
    c.header('Idempotent-Replayed', 'true');
    return answerWith(mediaUrl)(c, view, 201);
  },
});
