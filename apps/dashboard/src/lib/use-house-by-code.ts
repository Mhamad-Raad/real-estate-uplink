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
  if (listings.isPending) return { status: 'looking' };
  if (listings.data === undefined) {
    return {
      status: 'failed',
      retry: () => {
        void listings.refetch();
      },
    };
  }
  const house = listings.data.pages[0]?.items[0];
  return house === undefined ? { status: 'missing' } : { status: 'found', house };
};
