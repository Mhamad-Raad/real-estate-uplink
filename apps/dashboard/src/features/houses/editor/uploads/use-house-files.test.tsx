import { act, renderHook, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { sampleListingId } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHouseFiles } from './use-house-files';

it('reads the house again once for each piece of news, however many places ask', async () => {
  const api = createSampleApi();
  const house = await api.staff.getListing(sampleListingId(1));
  const queryClient = createQueryClient();
  const refresh = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={queryClient}>
      {children}
    </UplinkApiProvider>
  );
  // The files have a photo this older copy of the house does not show.
  const older = { ...house, photos: house.photos.slice(1) };
  const { rerender } = renderHook(
    ({ listing }) => [useHouseFiles(listing), useHouseFiles(listing)],
    { wrapper, initialProps: { listing: older } },
  );
  const reads = () => refresh.mock.calls.filter(([asked]) => asked?.queryKey?.includes(house.id));
  await waitFor(() => {
    expect(reads()).toHaveLength(1);
  });
  // Both agree again, and later the same news comes back.
  rerender({ listing: house });
  rerender({ listing: older });
  await waitFor(() => {
    expect(reads()).toHaveLength(2);
  });
});

describe('while the files are refused and the house is still shown', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.dispatchEvent(new Event('online'));
  });

  const pass = (seconds: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
    });

  /** Two places show the files, which are refused from now on. */
  const refused = async () => {
    vi.useFakeTimers();
    const { staff, ...rest } = createSampleApi();
    const reading = staff.getListing(sampleListingId(1));
    await vi.advanceTimersByTimeAsync(10);
    const listing = await reading;
    const { listListingMedia } = staff;
    const getListing = staff.getListing.bind(staff);
    const files = vi.fn(listListingMedia);
    const house = vi.fn(getListing);
    const queryClient = createQueryClient();
    queryClient.setDefaultOptions({ queries: { staleTime: 60_000, retry: false } });
    const api = { ...rest, staff: { ...staff, listListingMedia: files, getListing: house } };
    const { result } = renderHook(() => [useHouseFiles(listing), useHouseFiles(listing)] as const, {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <UplinkApiProvider api={api} queryClient={queryClient}>
          {children}
        </UplinkApiProvider>
      ),
    });
    await pass(1);
    const refuse = () =>
      files.mockRejectedValue(new UplinkApiError('FORBIDDEN', 'no', { requestId: 'r1' }));
    const allow = () => files.mockImplementation(listListingMedia);
    refuse();
    const read = () =>
      act(async () => {
        void result.current[0].refetch();
        await vi.advanceTimersByTimeAsync(10);
      });
    return { files, house, getListing, allow, read, result };
  };

  it('asks for the house again after the line was lost, then for the files', async () => {
    const { files, house, getListing, allow, read, result } = await refused();
    house.mockRejectedValue(new UplinkApiError('NETWORK', 'offline'));
    await read();
    await pass(1);
    expect(house).toHaveBeenCalledTimes(1);
    house.mockImplementation(getListing);
    allow();
    files.mockClear();
    await pass(16);
    expect(house).toHaveBeenCalledTimes(2);
    expect(files).toHaveBeenCalledTimes(1);
    expect(result.current[0].error).toBeNull();
    await pass(60);
    expect(house).toHaveBeenCalledTimes(2);
  });

  it('asks every 15 seconds, no faster, when the house is still theirs but not the files', async () => {
    const { files, house, read } = await refused();
    await read();
    await pass(1);
    house.mockClear();
    files.mockClear();
    await pass(60);
    expect(house.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(house.mock.calls.length).toBeLessThanOrEqual(4);
    expect(files.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it.each([
    {
      when: 'the tab is hidden',
      stop: () => {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      },
    },
    {
      when: 'the computer is offline',
      stop: () => {
        window.dispatchEvent(new Event('offline'));
      },
    },
  ])('asks nothing while $when', async ({ stop }) => {
    const { files, house, read } = await refused();
    house.mockRejectedValue(new UplinkApiError('NETWORK', 'offline'));
    await read();
    await pass(1);
    stop();
    house.mockClear();
    files.mockClear();
    await pass(60);
    expect(house).not.toHaveBeenCalled();
    expect(files).not.toHaveBeenCalled();
  });
});
