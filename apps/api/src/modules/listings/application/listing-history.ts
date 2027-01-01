import {
  type ListingHistoryAction,
  type ListingHistoryChange,
  type ListingHistoryPart,
  listingHistoryActionOf,
  listingStatusSchema,
  moneySchema,
} from '@uplink/contracts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { can } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { isSameValue } from './listing-audit.ts';
import { ensureMay } from './listing-writes.ts';
import type { ListingRepository } from './ports.ts';
import type {
  HistoryPage,
  ListingHistoryReader,
  ListingHistoryRecord,
  ListingHistorySlice,
} from './read-ports.ts';

/** A change of a house as one staff member may see it. */
export type ListingHistoryView = Pick<ListingHistoryRecord, 'id' | 'actor' | 'at'> & {
  readonly action: ListingHistoryAction;
  readonly changes: readonly ListingHistoryChange[];
};

/**
 * The audited fields the history names, and by which word; null for those that only follow
 * another change. The status and the price are told with their values instead. A field that is
 * not here is not told: the `rooms` of an import's cleared files are left out on purpose.
 */
export const PART_OF: Readonly<Record<string, ListingHistoryPart | null>> = {
  code: null,
  propertyType: 'propertyType',
  priceUsdCents: null,
  facts: 'facts',
  features: 'features',
  deedType: 'deedType',
  areaId: 'area',
  location: 'location',
  locationPrecision: 'location',
  address: 'address',
  title: 'title',
  description: 'description',
  owner: 'owner',
  internalNotes: 'internalNotes',
  featured: 'featured',
  photographerId: 'photographer',
  publishedAt: null,
  closedAt: null,
  photoIds: 'photos',
  ownerAgreementMediaId: 'agreement',
};

/** What the house itself shows only to those with `listing.viewPrivate`. */
const PRIVATE_PARTS: ReadonlySet<ListingHistoryChange['field']> = new Set([
  'owner',
  'internalNotes',
]);

type Snapshot = NonNullable<ListingHistoryRecord['after']>;

const statusChanges = (before: Snapshot, after: Snapshot): ListingHistoryChange[] => {
  const from = listingStatusSchema.safeParse(before.status);
  const to = listingStatusSchema.safeParse(after.status);
  return from.success && to.success ? [{ field: 'status', before: from.data, after: to.data }] : [];
};

const fieldsOf = (value: unknown): Snapshot =>
  typeof value === 'object' && value !== null ? { ...value } : {};

const priceChanges = (before: Snapshot, after: Snapshot): ListingHistoryChange[] => {
  const [from, to] = [fieldsOf(before.price), fieldsOf(after.price)];
  const amounts = (['official', 'ours'] as const).flatMap((field): ListingHistoryChange[] => {
    const old = moneySchema.safeParse({ amount: from[field], currency: from.currency });
    const now = moneySchema.safeParse({ amount: to[field], currency: to.currency });
    if (!old.success || !now.success || isSameValue(old.data, now.data)) return [];
    return [{ field, before: old.data, after: now.data }];
  });
  return isSameValue(from.terms, to.terms) ? amounts : [...amounts, { field: 'terms' }];
};

/** What changed between two snapshots, in one order. A value that cannot be read is left out. */
const changesOf = (before: Snapshot, after: Snapshot): ListingHistoryChange[] => {
  const parts = Object.entries(PART_OF).flatMap(([key, part]) =>
    part !== null && (key in before || key in after) ? [part] : [],
  );
  return [
    ...statusChanges(before, after),
    ...priceChanges(before, after),
    ...[...new Set(parts)].map((field) => ({ field })),
  ];
};

const isSeen = (field: ListingHistoryChange['field'], showsPrivate: boolean) =>
  showsPrivate || !PRIVATE_PARTS.has(field);

/** The audited fields this reader may hear of: a row with none of them is not read at all. */
const keysFor = (showsPrivate: boolean): string[] => [
  'status',
  'price',
  ...Object.entries(PART_OF).flatMap(([key, part]) =>
    part !== null && isSeen(part, showsPrivate) ? [key] : [],
  ),
];

/** One entry, told only from what this reader may see; none when nothing is left to tell. */
const viewsOf = (
  { id, actor, at, before, after }: ListingHistoryRecord,
  showsPrivate: boolean,
): ListingHistoryView[] => {
  // A new house has no earlier state: its first entry says only that it was added.
  if (before === null) return [{ id, actor, at, action: 'create', changes: [] }];
  const changes = changesOf(before, after ?? {}).filter(({ field }) => isSeen(field, showsPrivate));
  if (changes.length === 0) return [];
  return [{ id, actor, at, action: listingHistoryActionOf(changes), changes }];
};

/** Rows that turn out to hold nothing to tell are rare, so a page is full after one read or two. */
const MAX_READS = 10;

const readPage = async (
  read: (slice: ListingHistorySlice) => Promise<HistoryPage<ListingHistoryRecord>>,
  { after, limit }: ListingHistorySlice,
  showsPrivate: boolean,
): Promise<HistoryPage<ListingHistoryView>> => {
  const items: ListingHistoryView[] = [];
  let next = after;
  for (let reads = 0; reads < MAX_READS; reads += 1) {
    const page = await read({ after: next, limit: limit - items.length });
    items.push(...page.items.flatMap((record) => viewsOf(record, showsPrivate)));
    next = page.next;
    if (next === null || items.length === limit) break;
  }
  return { items, next };
};

type HistoryDependencies = {
  readonly listings: ListingRepository;
  readonly history: ListingHistoryReader;
};

/**
 * Who changed a house, when and what, newest first, for anyone who may see the house. Only those
 * who see the owner and the notes on the house learn that they changed, or that anything did.
 */
export const createListListingHistory =
  ({ listings, history }: HistoryDependencies) =>
  async (
    context: StaffContext,
    id: string,
    slice: ListingHistorySlice,
  ): Promise<HistoryPage<ListingHistoryView>> => {
    const listing = await listings.findById(id);
    if (listing === null) throw new NotFoundError('listing');
    ensureMay(context, 'dashboard.view', listing);
    const showsPrivate = can(context.actor, 'listing.viewPrivate', {
      assigneeId: listing.photographerId,
    });
    const keys = keysFor(showsPrivate);
    return readPage((part) => history.list(id, { keys }, part), slice, showsPrivate);
  };
