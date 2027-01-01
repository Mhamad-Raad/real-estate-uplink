import { NotFoundError } from '../../../shared/kernel/errors.ts';
import { ensureCan, type StaffAction } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { Transactions } from '../../../shared/kernel/transactions.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import type {
  MediaJobs,
  MediaListing,
  MediaListings,
  MediaRepository,
} from '../../media/application/ports.ts';
import type { TourImportRepository, TourRepository } from './ports.ts';

export type TourDependencies = {
  readonly tours: TourRepository;
  readonly imports: TourImportRepository;
  readonly listings: MediaListings;
  readonly media: MediaRepository;
  readonly jobs: MediaJobs;
  readonly audit: AuditTrail;
  readonly transactions: Transactions;
};

/** The house, when it is there and this member may do this with it. */
export const allowedHouse = (
  { actor }: StaffContext,
  action: StaffAction,
  listing: MediaListing | null,
): MediaListing => {
  if (listing === null) throw new NotFoundError('listing');
  ensureCan(actor, action, { assigneeId: listing.photographerId });
  return listing;
};
