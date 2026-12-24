'use client';

import { useStaffListings } from '@uplink/api-client';

const NO_SEARCH = {};

/**
 * Finds the house by its exact code; a search may also match other houses. Until a code is
 * complete it reads the first page of houses, which the Houses page has cached already.
 */
export const useHouseByCode = (code: string | undefined) => {
  const listings = useStaffListings(code === undefined ? NO_SEARCH : { q: code });
  const house = listings.data?.pages
    .flatMap(({ items }) => items)
    .find((item) => item.code === code);
  return { house, isLooking: code !== undefined && listings.isPending };
};
