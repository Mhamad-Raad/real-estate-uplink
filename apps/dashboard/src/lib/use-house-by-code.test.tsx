import { act, renderHook, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useHouseByCode } from './use-house-by-code';

const NONE = { items: [], nextCursor: null };

/** A code that had no house, looked up once and kept in the cache. */
const missed = async () => {
  const api = createSampleApi();
  const queryClient = createQueryClient();
  const list = vi.spyOn(api.staff, 'listListings').mockResolvedValueOnce(NONE);
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={queryClient}>
      {children}
    </UplinkApiProvider>
  );
  const { result } = renderHook(() => useHouseByCode('UPL-0002'), { wrapper });
  await waitFor(() => {
    expect(result.current.status).toBe('missing');
  });
  // Not awaited, so the state while it asks can be seen.
  const lookAgain = () => {
    act(() => {
      void queryClient.invalidateQueries();
    });
  };
  return { api, list, result, lookAgain };
};

describe('useHouseByCode with an old "no such house" in the cache', () => {
  it('is looking while it asks again, then finds the new house', async () => {
    const { api, list, result, lookAgain } = await missed();
    const answer = await api.staff.listListings({}, { limit: 1 });
    const later = Promise.withResolvers<typeof answer>();
    list.mockReturnValueOnce(later.promise);
    lookAgain();
    await waitFor(() => {
      expect(result.current.status).toBe('looking');
    });
    later.resolve(answer);
    await waitFor(() => {
      expect(result.current.status).toBe('found');
    });
  });

  it('has failed, not missing, when asking again fails', async () => {
    const { list, result, lookAgain } = await missed();
    list.mockRejectedValueOnce(new UplinkApiError('FORBIDDEN', 'No'));
    lookAgain();
    await waitFor(() => {
      expect(result.current.status).toBe('failed');
    });
  });
});
