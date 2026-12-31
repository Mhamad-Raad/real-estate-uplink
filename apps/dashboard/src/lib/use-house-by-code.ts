'use client';

import { useStaffListings } from '@uplink/api-client';
import type { StaffListing } from '@uplink/contracts';

/** `idle` until there is a whole code; `failed` when nobody can say if the house exists. */
export type HouseLookup =
  | { readonly status: 'idle' | 'looking' | 'missing' }
  | { readonly status: 'found'; readonly house: StaffListing }
  | { readonly status: 'failed'; readonly retry: () => void };

/** Finds a house by its exact code (UPL-0012), the way people name it; the API reads it by id. */
export const useHouseByCode = (code: string | undefined): HouseLookup => {
  const listings = useStaffListings(code === undefined ? {} : { code }, {
    enabled: code !== undefined,
  });
  if (code === undefined) return { status: 'idle' };
  const house = listings.data?.pages[0]?.items[0];
  if (house !== undefined) return { status: 'found', house };
  // An old "no such house" may be cached: it counts only once it was asked again.
  if (listings.isPending || listings.isFetching) return { status: 'looking' };
  if (listings.isError) {
    return {
      status: 'failed',
      retry: () => {
        void listings.refetch();
      },
    };
  }
  return { status: 'missing' };
};
