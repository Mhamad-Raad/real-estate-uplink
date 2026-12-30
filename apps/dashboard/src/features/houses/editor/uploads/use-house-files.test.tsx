import { renderHook, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { sampleListingId } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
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
