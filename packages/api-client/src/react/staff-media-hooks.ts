'use client';

import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { queryKeys } from '../query-keys.ts';
import { createPauses } from './media-pauses.ts';
import { useUplinkApi } from './provider.tsx';

/** Every file of a house, read again while one is on its way (`createPauses`). */
export const useListingMedia = (listingId: string) => {
  const api = useUplinkApi();
  const [pauseFor] = useState(createPauses);
  return useQuery({
    queryKey: queryKeys.staff.listingMedia(listingId),
    queryFn: ({ signal }) => api.staff.listListingMedia(listingId, { signal }),
    refetchInterval: ({ state }) => pauseFor(state, Date.now()),
  });
};

/** Reads the house again wherever it shows: its files changed, so its photos or agreement did. */
export const useRefreshListing = (listingId: string) => {
  const client = useQueryClient();
  return async () => {
    await Promise.all(
      [queryKeys.staff.listing(listingId), queryKeys.staff.listings(), queryKeys.public.all()].map(
        (queryKey) => client.invalidateQueries({ queryKey }),
      ),
    );
  };
};

/** The news each house was last read for, so two places that show its files ask once. */
const askedFor = new WeakMap<QueryClient, Map<string, string>>();

const isFirstToAsk = (client: QueryClient, listingId: string, news: string) => {
  const asked = askedFor.get(client) ?? new Map<string, string>();
  askedFor.set(client, asked);
  if (asked.get(listingId) === news) return false;
  asked.set(listingId, news);
  return true;
};

/**
 * Reads the house again when `news` changes: what its files say that the house does not yet, empty
 * when both agree. Once for each piece of news, so two answers that never agree cannot go round
 * forever.
 */
export const useRefreshListingOnNews = (listingId: string, news: string) => {
  const client = useQueryClient();
  const refresh = useRefreshListing(listingId);
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    if (isFirstToAsk(client, listingId, news) && news !== '') void latest.current();
  }, [client, listingId, news]);
};

const REFUSED_MS = 15_000;

/**
 * While the files on screen are refused (`refusedAt`, when that was) the house is read again every
 * 15 seconds, and the files once it answers: until the house is gone too, or the files are back. Not
 * while the tab is hidden or offline, as React Query then rests.
 */
export const useAskWhileRefused = (listingId: string, refusedAt: number | undefined) => {
  const api = useUplinkApi();
  const client = useQueryClient();
  const isRefused = refusedAt !== undefined;
  const { dataUpdatedAt } = useQuery({
    queryKey: queryKeys.staff.listing(listingId),
    queryFn: ({ signal }) => api.staff.getListing(listingId, { signal }),
    enabled: isRefused,
    refetchInterval: REFUSED_MS,
  });
  const hasAnswered = isRefused && dataUpdatedAt > refusedAt;
  useEffect(() => {
    if (!hasAnswered) return;
    const queryKey = queryKeys.staff.listingMedia(listingId);
    // Several places may show the files: they ask together.
    void client.refetchQueries({ queryKey, exact: true }, { cancelRefetch: false });
  }, [client, hasAnswered, listingId]);
};

/** Reads the files and the house again: a file that is added, done or gone changes both. */
export const useRefreshListingMedia = (listingId: string) => {
  const client = useQueryClient();
  const refreshListing = useRefreshListing(listingId);
  return async () => {
    const queryKey = queryKeys.staff.listingMedia(listingId);
    await Promise.all([client.invalidateQueries({ queryKey }), refreshListing()]);
  };
};

const useMediaWrite = <Result>(listingId: string, write: (mediaId: string) => Promise<Result>) => {
  const refresh = useRefreshListingMedia(listingId);
  return useMutation({
    mutationFn: write,
    // After a refusal too: the file may be gone, or someone else changed it.
    onSettled: refresh,
  });
};

export const useRemoveMedia = (listingId: string) => {
  const api = useUplinkApi();
  return useMediaWrite(listingId, (mediaId) => api.staff.removeMedia(mediaId));
};

export const useRetryMedia = (listingId: string) => {
  const api = useUplinkApi();
  return useMediaWrite(listingId, (mediaId) => api.staff.retryMedia(mediaId));
};

/**
 * Reads a private document and hands it to `onRead` (to save it, say). The bytes are not the answer of
 * the mutation, so nothing of the document stays in the cache.
 */
export const useReadDocument = (onRead: (document: Blob) => void) => {
  const api = useUplinkApi();
  return useMutation({
    mutationFn: async (mediaId: string) => {
      onRead(await api.staff.readDocument(mediaId));
    },
  });
};
