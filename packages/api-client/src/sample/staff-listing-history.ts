import {
  type ListingHistoryChange,
  type ListingHistoryEntry,
  type ListingHistoryPart,
  type StaffListing,
  listingHistoryActionOf,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import { isSameValue } from './same-value.ts';
import { seesPrivate } from './staff-listing-view.ts';
import { type SampleStore, answer, paginate } from './store.ts';

const PARTS: readonly (readonly [keyof StaffListing, ListingHistoryPart])[] = [
  ['propertyType', 'propertyType'],
  ['facts', 'facts'],
  ['features', 'features'],
  ['deedType', 'deedType'],
  ['areaId', 'area'],
  ['location', 'location'],
  ['locationPrecision', 'location'],
  ['address', 'address'],
  ['title', 'title'],
  ['description', 'description'],
  ['owner', 'owner'],
  ['internalNotes', 'internalNotes'],
  ['featured', 'featured'],
  ['photographerId', 'photographer'],
  ['photos', 'photos'],
  ['ownerAgreementMediaId', 'agreement'],
];
const PRIVATE_PARTS = new Set<ListingHistoryChange['field']>(['owner', 'internalNotes']);

/** As the API, the order of the features alone is no change. */
const comparable = (listing: StaffListing, key: keyof StaffListing) =>
  key === 'features' ? [...listing.features].sort() : listing[key];

const priceChanges = (before: StaffListing, after: StaffListing): ListingHistoryChange[] => {
  const moneyOf = ({ price }: StaffListing, field: 'official' | 'ours') => ({
    amount: price[field],
    currency: price.currency,
  });
  const amounts = (['official', 'ours'] as const).flatMap((field) => {
    const change = { field, before: moneyOf(before, field), after: moneyOf(after, field) };
    return isSameValue(change.before, change.after) ? [] : [change];
  });
  const sameTerms = isSameValue(before.price.terms, after.price.terms);
  return sameTerms ? amounts : [...amounts, { field: 'terms' }];
};

const changesOf = (before: StaffListing, after: StaffListing): ListingHistoryChange[] => {
  const parts = PARTS.flatMap(([key, part]) =>
    isSameValue(comparable(before, key), comparable(after, key)) ? [] : [part],
  );
  return [
    ...(before.status === after.status
      ? []
      : [{ field: 'status' as const, before: before.status, after: after.status }]),
    ...priceChanges(before, after),
    ...[...new Set(parts)].map((field) => ({ field })),
  ];
};

const keep = (store: SampleStore, listingId: string, entry: Omit<ListingHistoryEntry, 'id'>) => {
  const kept = store.state.listingHistory;
  store.state.listingHistory = [{ listingId, entry: { ...entry, id: kept.length + 1 } }, ...kept];
};

const stampOf = ({ actor, now }: SampleStore) => ({
  actor: { id: actor.id, name: actor.name },
  at: now().toISOString(),
});

export const keepAdded = (store: SampleStore, { id }: StaffListing) => {
  keep(store, id, { ...stampOf(store), action: 'create', changes: [] });
};

/** Keeps what a write changed, as the API's audit log does; a tour is no change of the house. */
export const keepChanged = (store: SampleStore, before: StaffListing, after: StaffListing) => {
  const changes = changesOf(before, after);
  if (changes.length === 0) return;
  const action = listingHistoryActionOf(changes);
  keep(store, after.id, { ...stampOf(store), action, changes });
};

/** Told only from the parts the house itself would show this member; none when none are left. */
const seenEntry = (store: SampleStore, entry: ListingHistoryEntry): ListingHistoryEntry[] => {
  if (entry.action === 'create' || seesPrivate(store)) return [entry];
  const changes = entry.changes.filter(({ field }) => !PRIVATE_PARTS.has(field));
  return changes.length === 0
    ? []
    : [{ ...entry, action: listingHistoryActionOf(changes), changes }];
};

/** Newest first. */
const historyOf = (store: SampleStore, listingId: string): ListingHistoryEntry[] =>
  store.state.listingHistory
    .filter((kept) => kept.listingId === listingId)
    .flatMap(({ entry }) => seenEntry(store, entry));

/** The history of houses, given how the sample API finds one the acting member may see. */
export const sampleHistoryApi =
  (findSeen: (store: SampleStore, id: string) => StaffListing) =>
  (store: SampleStore): Pick<StaffApi, 'listListingHistory'> => ({
    listListingHistory: (id, page, options) =>
      answer(store, options, () => paginate(historyOf(store, findSeen(store, id).id), page)),
  });
