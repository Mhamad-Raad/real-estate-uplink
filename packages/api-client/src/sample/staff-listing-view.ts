import {
  type Page,
  type PublishProblem,
  type StaffListing,
  publishProblems,
} from '@uplink/contracts';
import { type SampleStore, sampleError } from './store.ts';

/** Who handles the deal, as the API's `listing.viewPrivate`: they see the owner and the notes. */
const SEES_PRIVATE = new Set(['owner', 'admin', 'agent']);
const EDITS_HOUSES = SEES_PRIVATE;

export const seesPrivate = (store: SampleStore) => SEES_PRIVATE.has(store.actor.role);

/** A house as the acting member may see it: without the owner and notes unless theirs to see. */
export const shownListing = (store: SampleStore, listing: StaffListing): StaffListing => {
  if (seesPrivate(store)) return listing;
  const shown = { ...listing };
  delete shown.owner;
  delete shown.internalNotes;
  return shown;
};

export const shownPage = (store: SampleStore, page: Page<StaffListing>): Page<StaffListing> => ({
  ...page,
  items: page.items.map((listing) => shownListing(store, listing)),
});

export const editsHouses = (store: SampleStore) => EDITS_HOUSES.has(store.actor.role);

/** Refuses a house write to a role that never edits houses, before anything changes. */
export const ensureEditsHouses = (store: SampleStore) => {
  if (!editsHouses(store)) {
    throw sampleError('FORBIDDEN', 'This role cannot change houses.');
  }
};

/** Photographers see only the houses assigned to them, as in the API. */
const seesHouse = ({ actor }: SampleStore, { photographerId }: StaffListing) =>
  actor.role !== 'photographer' || photographerId === actor.id;

export const listingsInReach = (store: SampleStore): readonly StaffListing[] =>
  store.state.listings.filter((listing) => seesHouse(store, listing));

/** Refuses work on photos and tours to a viewer, and to a photographer on a house that is not theirs. */
export const ensureWorksOnMedia = (store: SampleStore, listing: StaffListing) => {
  if (!editsHouses(store) && store.actor.role !== 'photographer') {
    throw sampleError('FORBIDDEN', 'This role cannot change photos or tours.');
  }
  ensureSeesHouse(store, listing);
};

/** Only they decide what customers see. */
const PUBLISHES = new Set(['owner', 'admin']);

export const ensurePublishes = (store: SampleStore) => {
  if (!PUBLISHES.has(store.actor.role)) {
    throw sampleError('FORBIDDEN', 'This role cannot publish.');
  }
};

export const ensureSeesHouse = (store: SampleStore, listing: StaffListing) => {
  if (!seesHouse(store, listing)) throw sampleError('FORBIDDEN', 'This house is not yours to see.');
};

/** What publishing still needs, the area included: customers no longer see an archived one. */
export const publishMissing = (store: SampleStore, listing: StaffListing): PublishProblem[] => {
  const area = store.state.areas.find(({ id }) => id === listing.areaId);
  // A missing area counts as archived: customers cannot see it either.
  const archived = area?.archivedAt !== null;
  return [...publishProblems(listing), ...(archived ? (['area_archived'] as const) : [])];
};
