import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffMedia } from '@uplink/contracts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';

/** How often the files are read again: soon while one is being checked, seldom while one is sent. */
const CHECKING_MS = 3000;
const SENDING_MS = 15_000;

const pauseFor = (files: readonly StaffMedia[]) => {
  if (files.some(({ status }) => status === 'processing')) return CHECKING_MS;
  return files.some(({ status }) => status === 'uploading') ? SENDING_MS : false;
};

/**
 * Every file of a house, read again every few seconds while one is being sent or processed. It
 * stops after a failure (a session that ended would fail every time), until it is asked again.
 */
export const useListingMedia = (listingId: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.listingMedia(listingId),
    queryFn: ({ signal }) => api.staff.listListingMedia(listingId, { signal }),
    refetchInterval: ({ state }) => (state.status === 'error' ? false : pauseFor(state.data ?? [])),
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
