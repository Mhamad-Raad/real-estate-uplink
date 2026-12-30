import { act, renderHook } from '@testing-library/react';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, createSampleStaffAuth } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { writeOf } from '../editor/form/listing-write';
import { useAddingHouse } from './use-adding-house';

it('sends the same house for a press that comes before the lost answer is drawn', async () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const [house] = (await api.staff.listListings({}, {})).items;
  if (!house) throw new Error('The samples have no house');
  const listing = { ...writeOf(house), featured: null };
  const create = vi.spyOn(api.staff, 'createListing');
  create.mockRejectedValueOnce(new UplinkApiError('NETWORK', 'No answer'));
  const queryClient = createQueryClient();
  const auth = createSampleStaffAuth();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={queryClient}>
      <StaffAuthProvider auth={auth}>{children}</StaffAuthProvider>
    </UplinkApiProvider>
  );
  const onAdded = vi.fn();
  const { result } = renderHook(() => useAddingHouse(onAdded), { wrapper });
  const { submit } = result.current;
  const read = () => Promise.resolve(listing);
  await act(async () => {
    await submit(read);
    await submit(read);
  });
  expect(onAdded).toHaveBeenCalledOnce();
  const [first, second] = create.mock.calls;
  expect(second).toEqual(first);
});
