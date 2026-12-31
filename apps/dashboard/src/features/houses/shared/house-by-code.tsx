'use client';

import { useDropTakenListing } from '@uplink/api-client';
import { listingCodeSchema } from '@uplink/contracts';
import { type ReactNode, useState } from 'react';
import { useStaffRole } from '@/lib/staff-role';
import { type HouseLookup, useHouseByCode } from '@/lib/use-house-by-code';

type HouseByCodeProps = {
  readonly code: string;
  /** Shown while the code is looked up. */
  readonly loading: ReactNode;
  readonly notFound: ReactNode;
  readonly error: (retry: () => void) => ReactNode;
  readonly children: (id: string) => ReactNode;
};

/**
 * A photographer's house that was found and is missing now was taken from them. The page that would
 * hear so from the house itself is gone by then, so its copies are dropped here.
 */
const useDropMissing = (code: string, lookup: HouseLookup) => {
  const { role } = useStaffRole();
  const [last, setLast] = useState<{ readonly code: string; readonly id: string }>();
  const found = lookup.status === 'found' ? lookup.house.id : undefined;
  if (found !== undefined && (last?.id !== found || last.code !== code)) {
    setLast({ code, id: found });
  }
  const id = last?.code === code ? last.id : undefined;
  useDropTakenListing(id, role === 'photographer' && lookup.status === 'missing');
};

/**
 * Pages are addressed by the code people know (UPL-0012); the API reads a house by its id. This
 * finds the id once, then the page loads the house itself, so saves keep it fresh.
 */
export const HouseByCode = ({ code, loading, notFound, error, children }: HouseByCodeProps) => {
  const lookup = useHouseByCode(listingCodeSchema.safeParse(code).success ? code : undefined);
  useDropMissing(code, lookup);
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
