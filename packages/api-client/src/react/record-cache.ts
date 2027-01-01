'use client';

import {
  type InfiniteData,
  type QueryClient,
  type QueryKey,
  useQueryClient,
} from '@tanstack/react-query';
import type { Page, StaffListing, StaffSettings, StaffTour, TourImport } from '@uplink/contracts';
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
  answer: StaffListing | StaffTour | TourImport,
) => {
  if (client.getQueryData(queryKey) === undefined) return;
  await client.cancelQueries({ queryKey, exact: true });
  client.setQueryData(queryKey, (old?: StaffListing | StaffTour | TourImport | null) =>
    old === undefined ? undefined : answer,
  );
};

type Saved = { readonly id: string };

/** What a staff write answers: the saved record, or all there is (an order, the settings). */
export type Answer = Saved | readonly Saved[] | StaffSettings;

/** What the cache holds of a kind: an answer like those, or a list in pages. */
type Cached = Answer | InfiniteData<Page<Saved>>;

/** `cached` with `answer` in it. A whole list gets a new record at its end until it is read again. */
const withAnswer = (cached: Cached, answer: Answer): Cached => {
  if (!('id' in answer) || 'id' in cached) return answer;
  const replaced = (items: readonly Saved[]) =>
    items.map((item) => (item.id === answer.id ? answer : item));
  if ('pages' in cached) {
    const pages = cached.pages.map((page) => ({ ...page, items: replaced(page.items) }));
    return { ...cached, pages };
  }
  if (!('length' in cached)) return cached;
  return cached.some(({ id }) => id === answer.id) ? replaced(cached) : [...cached, answer];
};

/**
 * Shows what a save answered wherever `keys` hold it, so the next change sends the new version
 * without waiting for a read. As in `keepAnswer`, reads under way are cancelled and nothing that
 * was dropped comes back. Read `keys` again after it.
 */
export const showAnswer = async (
  client: QueryClient,
  keys: readonly QueryKey[],
  answer: Answer,
) => {
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  for (const queryKey of keys) {
    client.setQueriesData<Cached>({ queryKey }, (cached) =>
      cached === undefined ? undefined : withAnswer(cached, answer),
    );
  }
};

/** After a listing changes, its lists, counts and history are read again. */
export const useRefreshAround = () => {
  const client = useQueryClient();
  return (id: string) =>
    Promise.all(
      [
        queryKeys.staff.listings(),
        queryKeys.staff.listingPrices(id),
        queryKeys.staff.listingHistory(id),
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
