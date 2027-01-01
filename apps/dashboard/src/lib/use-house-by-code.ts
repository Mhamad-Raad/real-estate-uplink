'use client';

import { useDropTakenListing, useStaffListings } from '@uplink/api-client';
import type { StaffListing } from '@uplink/contracts';
import { useState } from 'react';
import { useStaffRole } from './staff-role';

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

/**
 * A photographer's house that was found and is missing now was taken from them. The page that would
 * hear so from the house itself is gone by then, so its copies are dropped here.
 */
export const useDropMissingHouse = (code: string, lookup: HouseLookup) => {
  const { role } = useStaffRole();
  const [last, setLast] = useState<{ readonly code: string; readonly id: string }>();
  const found = lookup.status === 'found' ? lookup.house.id : undefined;
  if (found !== undefined && (last?.id !== found || last.code !== code)) {
    setLast({ code, id: found });
  }
  const id = last?.code === code ? last.id : undefined;
  useDropTakenListing(id, role === 'photographer' && lookup.status === 'missing');
};
