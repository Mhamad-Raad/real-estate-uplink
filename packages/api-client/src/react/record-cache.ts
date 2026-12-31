'use client';

import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import type { StaffListing, StaffTour } from '@uplink/contracts';
import { useEffect } from 'react';
import { queryKeys } from '../query-keys.ts';

/**
 * Keeps what a save answered as the record on screen. A read still under way may have started
 * before the save, and would put the old values back, so it is cancelled first. Lists need no such
 * step: they are read again after a save, which replaces a read under way.
 *
 * Only a record that is still there is replaced. One that was dropped (the next member signed in, or
 * the house was taken from its reader) must not come back with an answer meant for someone else.
 */
export const keepAnswer = async (
  client: QueryClient,
  queryKey: readonly unknown[],
  answer: StaffListing | StaffTour,
) => {
  if (client.getQueryData(queryKey) === undefined) return;
  await client.cancelQueries({ queryKey, exact: true });
  client.setQueryData(queryKey, (old?: StaffListing | StaffTour) =>
    old === undefined ? undefined : answer,
  );
};

/** After a listing changes, its lists, counts and history are read again. */
export const useRefreshAround = () => {
  const client = useQueryClient();
  return (id: string) =>
    Promise.all(
      [
        queryKeys.staff.listings(),
        queryKeys.staff.listingPrices(id),
        queryKeys.staff.overview(),
        queryKeys.staff.activity(),
        queryKeys.public.all(),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
};

/**
 * Drops the copy of a house once `isTaken`: its reader may no longer see it. It stays gone when
 * the next read fails in some other way, until one succeeds. The query itself stays, with its
 * error; removing it would make the page ask again at once, over and over.
 */
export const useDropTakenListing = (id: string, isTaken: boolean) => {
  const client = useQueryClient();
  useEffect(() => {
    if (!isTaken) return;
    client
      .getQueryCache()
      .find({ queryKey: queryKeys.staff.listing(id), exact: true })
      ?.setState({ data: undefined, dataUpdatedAt: 0 });
  }, [client, id, isTaken]);
};
