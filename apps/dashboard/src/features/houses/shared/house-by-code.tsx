'use client';

import { listingCodeSchema } from '@uplink/contracts';
import type { ReactNode } from 'react';
import { useDropMissingHouse, useHouseByCode } from '@/lib/use-house-by-code';

type HouseByCodeProps = {
  readonly code: string;
  /** Shown while the code is looked up. */
  readonly loading: ReactNode;
  readonly notFound: ReactNode;
  readonly error: (retry: () => void) => ReactNode;
  readonly children: (id: string) => ReactNode;
};

/**
 * Pages are addressed by the code people know (UPL-0012); the API reads a house by its id. This
 * finds the id once, then the page loads the house itself, so saves keep it fresh.
 */
export const HouseByCode = ({ code, loading, notFound, error, children }: HouseByCodeProps) => {
  const lookup = useHouseByCode(listingCodeSchema.safeParse(code).success ? code : undefined);
  useDropMissingHouse(code, lookup);
  switch (lookup.status) {
    case 'looking':
      return loading;
    case 'failed':
      return error(lookup.retry);
    case 'found':
      return children(lookup.house.id);
    // A code that cannot exist is not worth a search.
    case 'idle':
    case 'missing':
      return notFound;
  }
};
