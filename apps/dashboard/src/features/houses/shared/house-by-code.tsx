'use client';

import { useStaffListings } from '@uplink/api-client';
import { listingCodeSchema } from '@uplink/contracts';
import type { ReactNode } from 'react';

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
export const HouseByCode = ({ code, ...props }: HouseByCodeProps) =>
  listingCodeSchema.safeParse(code).success ? <Lookup code={code} {...props} /> : props.notFound;

const Lookup = ({ code, loading, notFound, error, children }: HouseByCodeProps) => {
  const query = useStaffListings({ code });
  if (query.isPending) return loading;
  if (query.data === undefined) {
    return error(() => {
      void query.refetch();
    });
  }
  const id = query.data.pages[0]?.items[0]?.id;
  return id === undefined ? notFound : children(id);
};
