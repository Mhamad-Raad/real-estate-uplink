import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffMedia } from '@uplink/contracts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';

/** How often the files are read again while one is on its way. */
const ON_ITS_WAY_MS = 3000;

const isOnItsWay = ({ status }: StaffMedia) => status === 'uploading' || status === 'processing';

/**
 * Every file of a house, read again every few seconds while one is being sent or processed. It
 * stops after a failure (a session that ended would fail every time), until it is asked again.
 */
export const useListingMedia = (listingId: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.listingMedia(listingId),
    queryFn: ({ signal }) => api.staff.listListingMedia(listingId, { signal }),
    refetchInterval: ({ state }) =>
      state.status !== 'error' && state.data?.some(isOnItsWay) === true ? ON_ITS_WAY_MS : false,
  });
};

/** Reads the files and the house again: a file that is added, done or gone changes both. */
export const useRefreshListingMedia = (listingId: string) => {
  const client = useQueryClient();
  return async () => {
    await Promise.all(
      [
        queryKeys.staff.listingMedia(listingId),
        queryKeys.staff.listing(listingId),
        queryKeys.staff.listings(),
        queryKeys.public.all(),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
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
