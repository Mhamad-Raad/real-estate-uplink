import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { StaffMedia } from '@uplink/contracts';
import { sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  queryKeys,
  UplinkApiProvider,
  useDropTakenListing,
  useFileArrived,
  useForgetAnswers,
  useListingMedia,
  useReadDocument,
  useRemoveMedia,
  useRetryMedia,
} from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const HOUSE = sampleListingId(1);
const KEY = queryKeys.staff.listingMedia(HOUSE);

const setup = async () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={client}>
      {children}
    </UplinkApiProvider>
  );
  const { media } = await api.staff.startMediaUpload(HOUSE, {
    kind: 'photo',
    contentType: 'image/jpeg',
    bytes: 8,
  });
  const view = renderHook(
    ({ isTaken }: { readonly isTaken: boolean }) => {
      useDropTakenListing(HOUSE, isTaken);
      const { data, isSuccess } = useListingMedia(HOUSE);
      return {
        files: { data, isSuccess },
        remove: useRemoveMedia(HOUSE),
        retry: useRetryMedia(HOUSE),
        arrived: useFileArrived(HOUSE),
        read: useReadDocument(() => undefined),
        forget: useForgetAnswers(),
      };
    },
    { wrapper, initialProps: { isTaken: false } },
  );
  await waitFor(() => {
    expect(view.result.current.files.isSuccess).toBe(true);
  });
  const file = () => view.result.current.files.data?.find(({ id }) => id === media.id);
  /** From here on nothing that is read again ever answers. */
  const hangReads = () => {
    const hang = () => new Promise<never>(() => undefined);
    Object.assign(api.staff, { listListingMedia: hang, getListing: hang, listListings: hang });
  };
  return { api, client, media, view, file, hangReads };
};

const checked = (media: StaffMedia): StaffMedia => ({ ...media, status: 'processing' });

afterEach(() => {
  onlineManager.setOnline(true);
});

it('shows a file that arrived, or is tried again, without waiting for a read', async () => {
  const { api, media, view, file, hangReads } = await setup();
  hangReads();
  await act(() => view.result.current.arrived(checked(media)));
  await waitFor(() => {
    expect(file()?.status).toBe('processing');
  });
  vi.spyOn(api.staff, 'retryMedia').mockResolvedValue({ ...checked(media), bytes: 9 });
  await act(() => view.result.current.retry.mutateAsync(media.id));
  await waitFor(() => {
    expect(file()?.bytes).toBe(9);
  });
});

it('takes a removed file away without waiting for a read', async () => {
  const { media, view, file, hangReads } = await setup();
  hangReads();
  await act(() => view.result.current.remove.mutateAsync(media.id));
  await waitFor(() => {
    expect(file()).toBeUndefined();
  });
  expect(view.result.current.files.data).not.toHaveLength(0);
});

it('reads the files again after a refusal, without waiting for them', async () => {
  const { api, media, view } = await setup();
  const list = vi
    .spyOn(api.staff, 'listListingMedia')
    .mockReturnValue(new Promise<never>(() => undefined));
  vi.spyOn(api.staff, 'removeMedia').mockRejectedValue(new Error('no'));
  await act(() => expect(view.result.current.remove.mutateAsync(media.id)).rejects.toThrow('no'));
  expect(list).toHaveBeenCalled();
});

it('puts no files back that were forgotten, or taken with their house', async () => {
  const forgotten = await setup();
  const { arrived, forget } = forgotten.view.result.current;
  forgotten.view.unmount();
  forget();
  await arrived(checked(forgotten.media));
  expect(forgotten.client.getQueryData(KEY)).toBeUndefined();

  const taken = await setup();
  taken.hangReads();
  taken.view.rerender({ isTaken: true });
  await waitFor(() => {
    expect(taken.client.getQueryData(KEY)).toBeUndefined();
  });
  await act(() => taken.view.result.current.arrived(checked(taken.media)));
  expect(taken.client.getQueryData(KEY)).toBeUndefined();
});

it('refuses at once while offline', async () => {
  const { api, media, view } = await setup();
  api.controls.setFailure('NETWORK');
  onlineManager.setOnline(false);
  act(() => {
    view.result.current.remove.mutate(media.id);
    view.result.current.retry.mutate(media.id);
    view.result.current.read.mutate(media.id);
  });
  await waitFor(() => {
    const { remove, retry, read } = view.result.current;
    for (const { error } of [remove, retry, read]) {
      expect(error).toMatchObject({ code: 'NETWORK' });
    }
  });
});
