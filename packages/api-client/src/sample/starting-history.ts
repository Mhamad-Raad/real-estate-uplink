import type {
  ListingHistoryEntry,
  ListingStatus,
  StaffListing,
  StaffMember,
} from '@uplink/contracts';

/** A kept change of one house. */
export type KeptHistory = { readonly listingId: string; readonly entry: ListingHistoryEntry };

/** What a house would have behind it when the samples start: added, published, then closed. */
export const startingHistory = (
  listings: readonly StaffListing[],
  team: readonly StaffMember[],
): KeptHistory[] => {
  const nameOf = new Map(team.map(({ id, name }) => [id, name]));
  const byMember = (id: string) => ({ id, name: nameOf.get(id) ?? 'Sample' });
  const moved = (before: ListingStatus, after: ListingStatus) => ({
    action: 'change_status' as const,
    changes: [{ field: 'status' as const, before, after }],
  });
  return listings
    .flatMap(({ id, status, createdBy, createdAt, publishedAt, closedAt }) => {
      const actor = byMember(createdBy);
      const steps = [
        { actor, at: createdAt, action: 'create' as const, changes: [] },
        ...(publishedAt === null
          ? []
          : [{ actor, at: publishedAt, ...moved('in_review', 'published') }]),
        ...(closedAt === null ? [] : [{ actor, at: closedAt, ...moved('published', status) }]),
      ];
      return steps.map((entry) => ({ listingId: id, entry }));
    })
    .map(({ listingId, entry }, index) => ({ listingId, entry: { ...entry, id: index + 1 } }))
    .reverse();
};
