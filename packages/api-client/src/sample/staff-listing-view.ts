import type { Page, StaffListing } from '@uplink/contracts';
import { type SampleStore, sampleError } from './store.ts';

/** Who handles the deal, as the API's `listing.viewPrivate`: they see the owner and the notes. */
const SEES_PRIVATE = new Set(['owner', 'admin', 'agent']);
const EDITS_HOUSES = SEES_PRIVATE;

/** A house as the acting member may see it: without the owner and notes unless theirs to see. */
export const shownListing = (store: SampleStore, listing: StaffListing): StaffListing => {
  if (SEES_PRIVATE.has(store.actor.role)) return listing;
  const shown = { ...listing };
  delete shown.owner;
  delete shown.internalNotes;
  return shown;
};

export const shownPage = (store: SampleStore, page: Page<StaffListing>): Page<StaffListing> => ({
  ...page,
  items: page.items.map((listing) => shownListing(store, listing)),
});

/** Refuses a house write to a role that never edits houses, before anything changes. */
export const ensureEditsHouses = (store: SampleStore) => {
  if (!EDITS_HOUSES.has(store.actor.role)) {
    throw sampleError('FORBIDDEN', 'This role cannot change houses.');
  }
};

/** Refuses a change of the photos to a role that never sends files. */
export const ensureSendsFiles = (store: SampleStore) => {
  if (store.actor.role !== 'photographer') ensureEditsHouses(store);
};
