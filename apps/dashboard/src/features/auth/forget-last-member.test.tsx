import { render, screen, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiProvider, useStaffListings } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { expect, it } from 'vitest';
import { ForgetLastMember } from './forget-last-member';

const Houses = () => <p>Houses: {useStaffListings({}).data?.pages.length ?? 'none'}</p>;

it('a sign-in page empties the memory of the member before, however it was opened', async () => {
  const queryClient = createQueryClient();
  const api = createSampleApi();
  const page = (isSignIn: boolean) => (
    <UplinkApiProvider api={api} queryClient={queryClient}>
      {isSignIn ? <ForgetLastMember /> : <Houses />}
    </UplinkApiProvider>
  );
  const { rerender } = render(page(false));
  await screen.findByText('Houses: 1');
  rerender(page(true));
  await waitFor(() => {
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });
  rerender(page(false));
  expect(screen.getByText('Houses: none')).toBeTruthy();
});
