'use client';

import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import type { StaffListing, StaffTour, TourImport } from '@uplink/contracts';
import { useEffect } from 'react';
import { queryKeys } from '../query-keys.ts';

/**
 * Keeps what a save answered as the record on screen. A read still under way may have started
 * before the save, and would put the old values back, so it is cancelled first. Lists need no such
 * step: they are read again after a save, which replaces a read under way.
 */
export const keepAnswer = async (
  client: QueryClient,
  queryKey: readonly unknown[],
  answer: StaffListing | StaffTour | TourImport,
) => {
  await client.cancelQueries({ queryKey, exact: true });
  client.setQueryData(queryKey, answer);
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
 * Drops the copies of a house, its files and its tour once `isTaken`: their reader may no longer see them.
 * They stay gone when the next read fails in some other way, until one succeeds. The queries stay,
 * with their errors; removing them would make the page ask again at once, over and over. A read
 * under way is stopped first: stopped later, it would put back what was there when it began.
 */
export const useDropTakenListing = (id: string | undefined, isTaken: boolean) => {
  const client = useQueryClient();
  useEffect(() => {
    if (id === undefined || !isTaken) return;
    for (const queryKey of [
      queryKeys.staff.listing(id),
      queryKeys.staff.listingMedia(id),
      queryKeys.staff.tour(id),
      queryKeys.staff.tourImport(id),
    ]) {
      void client.cancelQueries({ queryKey, exact: true }).then(() => {
        client
          .getQueryCache()
          .find({ queryKey, exact: true })
          ?.setState({ data: undefined, dataUpdatedAt: 0 });
      });
    }
  }, [client, id, isTaken]);
};
