import { render, screen, waitFor } from '@testing-library/react';
import { createQueryClient, queryKeys, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { sampleListingId } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { expect, it, vi } from 'vitest';
import type * as Role from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { TourEditorScreen } from './tour-editor-screen';

type RoleModule = typeof Role;
vi.mock('@/lib/staff-role', async (original) => ({
  ...(await original<RoleModule>()),
  useStaffRole: () => ({ role: 'photographer' }),
  useCan: () => false,
}));
vi.mock('./tour-workspace', () => ({ TourWorkspace: () => <p>The editor</p> }));

it('forgets the tour of a house that was taken from this photographer', async () => {
  const api = createSampleApi();
  const list = api.staff.listListings.bind(api.staff);
  let isTaken = false;
  const staff = {
    ...api.staff,
    listListings: async (...args: Parameters<typeof list>) =>
      isTaken ? { items: [], nextCursor: null } : list(...args),
  };
  const client = createQueryClient();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={{ ...api, staff }} queryClient={client}>
        <TourEditorScreen code="UPL-0001" />
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  const tour = queryKeys.staff.tour(sampleListingId(1));
  expect(await screen.findByText('The editor')).toBeTruthy();
  expect(client.getQueryData(tour)).toBeTruthy();
  isTaken = true;
  await client.invalidateQueries({ queryKey: queryKeys.staff.listings() });
  expect(await screen.findByText(messages.en.dashboardTours.notFoundTitle)).toBeTruthy();
  await waitFor(() => {
    expect(client.getQueryData(tour)).toBeUndefined();
  });
});
