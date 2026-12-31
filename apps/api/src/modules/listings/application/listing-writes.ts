import type { Clock } from '../../../shared/kernel/clock.ts';
import { NotFoundError, VersionConflictError } from '../../../shared/kernel/errors.ts';
import { ensureCan, type StaffAction } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { ensureVersion, stamped, type Listing } from '../domain/listing.ts';
import type { ListingPrice } from '../domain/listing-price.ts';
import { priceChanges } from '../domain/price-history.ts';
import { listingDiff } from './listing-audit.ts';
import { listingRowOf } from './listing-row.ts';
import type {
  ExchangeRate,
  ListingAreas,
  ListingPriceHistory,
  ListingRepository,
  PriceHistoryEntry,
} from './ports.ts';

export type ListingWriteDependencies = {
  readonly listings: ListingRepository;
  readonly areas: ListingAreas;
  readonly priceHistory: ListingPriceHistory;
  readonly exchangeRate: ExchangeRate;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
  readonly clock: Clock;
};

/** The audit actions of house writes, `<entity>.<verb>`. */
export type ListingAuditAction =
  | 'listing.create'
  | 'listing.update'
  | 'listing.setPrices'
  | 'listing.changeStatus'
  | 'listing.feature'
  | 'listing.unfeature'
  | 'listing.assignPhotographer';

/** Photographers only work on the houses assigned to them. */
export const ensureMay = (context: StaffContext, action: StaffAction, listing: Listing) => {
  ensureCan(context.actor, action, { assigneeId: listing.photographerId });
};

export type ListingTarget = { readonly id: string; readonly version: number };

/** The house a write changes: it must exist, the actor may do `action`, and the version match. */
export const loadForWrite = async (
  listings: ListingRepository,
  context: StaffContext,
  action: StaffAction,
  { id, version }: ListingTarget,
): Promise<Listing> => {
  const listing = await listings.findById(id);
  if (listing === null) throw new NotFoundError('listing');
  ensureMay(context, action, listing);
  ensureVersion(listing, version);
  return listing;
};

/** History rows for every amount that changed. */
export const historyOf = (
  listingId: string,
  before: ListingPrice | null,
  after: ListingPrice,
  { actorId, now }: { readonly actorId: string; readonly now: Date },
): PriceHistoryEntry[] =>
  priceChanges(before, after).map((change) => ({
    ...change,
    listingId,
    changedBy: actorId,
    changedAt: now,
  }));

/**
 * Saves `next` over `current` on the open unit of work: the row only if its version is still the
 * one read, then the price history and the audit entry. A write that changes nothing saves
 * nothing and answers the house as it is.
 */
export const saveChange = async (
  deps: Pick<ListingWriteDependencies, 'listings' | 'priceHistory' | 'audit'>,
  context: StaffContext,
  change: { readonly current: Listing; readonly next: Listing; readonly now: Date },
  action: ListingAuditAction,
): Promise<Listing> => {
  const { current, next, now } = change;
  const diff = listingDiff(current, next);
  if (diff === null) return current;
  const stamp = { actorId: context.actor.id, now };
  const saved = stamped(next, stamp);
  if (!(await deps.listings.update(listingRowOf(saved), current.version))) {
    throw new VersionConflictError('listing');
  }
  const history = historyOf(saved.id, current.price, saved.price, stamp);
  if (history.length > 0) await deps.priceHistory.append(history);
  await deps.audit.recordStaffWrite(context, {
    action,
    entity: 'listing',
    entityId: saved.id,
    ...diff,
  });
  return saved;
};
