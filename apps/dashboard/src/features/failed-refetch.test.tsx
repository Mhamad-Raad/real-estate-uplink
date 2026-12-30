import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createQueryClient,
  FIRST_PAGE,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { ActivityLog } from './activity/activity-log';
import { AreasBoard } from './areas/areas-board';
import { HomeSectionsBoard } from './home-sections/home-sections-board';
import { HouseTab } from './houses/editor/house-tab';
import { LeadDetail } from './leads/lead-detail';
import { LeadsBoard } from './leads/leads-board';
import { OverviewDashboard } from './overview/overview-dashboard';
import { CompanySettings } from './settings/company-settings';
import { SubmissionDetail } from './submissions/submission-detail';
import { SubmissionsBoard } from './submissions/submissions-board';
import { TeamBoard } from './team/team-board';
import { TourEditorScreen } from './tours/tour-editor-screen';
import { TourList } from './tours/tour-list';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);

type Sample = ReturnType<typeof createSampleApi>;
const HOUSE = 'UPL-0001';

const firstLead = async (api: Sample) => (await api.staff.listLeads({}, FIRST_PAGE)).items[0];
const firstSubmission = async (api: Sample) =>
  (await api.staff.listSubmissions({}, FIRST_PAGE)).items[0];

const SCREENS: Record<string, (api: Sample) => ReactNode | Promise<ReactNode>> = {
  activity: () => <ActivityLog />,
  areas: () => <AreasBoard />,
  'home sections': () => <HomeSectionsBoard />,
  'house details': () => <HouseTab code={HOUSE} tab="details" />,
  'house history': () => <HouseTab code={HOUSE} tab="history" />,
  'house tour': () => <HouseTab code={HOUSE} tab="tour" />,
  'one lead': async (api) => <LeadDetail id={(await firstLead(api))?.id ?? ''} />,
  leads: () => <LeadsBoard />,
  overview: () => <OverviewDashboard />,
  settings: () => <CompanySettings />,
  'one submission': async (api) => <SubmissionDetail id={(await firstSubmission(api))?.id ?? ''} />,
  submissions: () => <SubmissionsBoard />,
  team: () => <TeamBoard />,
  'tour editor': () => <TourEditorScreen code={HOUSE} />,
  tours: () => <TourList />,
};

/** Loading a screen's modules and data can take seconds on a busy machine. */
const SLOW_MACHINE_MS = 20_000;
vi.setConfig({ testTimeout: 2 * SLOW_MACHINE_MS });

/** A skeleton or a "Loading" for screen readers: data or a lazily loaded part is still on its way. */
const isLoadingShown = () =>
  document.querySelector('.animate-pulse') !== null ||
  screen
    .queryAllByRole('status')
    .some((status) =>
      [status.textContent, status.getAttribute('aria-label')].includes(messages.en.states.loading),
    );

/** Shows a screen with its data loaded; `failRefetch` is a window focus while the API is down. */
const showLoaded = async (screenOf: (api: Sample) => ReactNode | Promise<ReactNode>) => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const queryClient = createQueryClient();
  const content = await screenOf(api);
  const { container } = render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <StaffRoleProvider staff={undefined}>{content}</StaffRoleProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  const queries = () => queryClient.getQueryCache().getAll();
  const nextTick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const isSettled = () =>
    queries().length > 0 &&
    queries().every(({ state }) => state.status === 'success' && state.fetchStatus === 'idle') &&
    !isLoadingShown();
  // One query can start another (a house by its code, then by its id), so it must stay settled
  // once the last answer is drawn.
  do {
    await waitFor(
      () => {
        expect(isSettled()).toBe(true);
      },
      { timeout: SLOW_MACHINE_MS },
    );
    await nextTick();
  } while (!isSettled());
  const failRefetch = async () => {
    // A final error, so the hooks do not retry on their own first. Not FORBIDDEN: a house that is no
    // longer the reader's to see does leave the page.
    api.controls.setFailure('VALIDATION_FAILED');
    await act(() => queryClient.invalidateQueries());
    await nextTick();
    expect(queries().some(({ state }) => state.status === 'error')).toBe(true);
  };
  return { container, failRefetch };
};

describe('a refetch that fails after the first load', () => {
  it.each(Object.entries(SCREENS))('keeps the content of: %s', async (_name, screenOf) => {
    // The screen itself: the drag library adds its help text beside it, whenever it is ready.
    const { container, failRefetch } = await showLoaded(screenOf);
    const before = container.textContent;
    expect(before).not.toBe('');
    await failRefetch();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(container.textContent).toBe(before);
  });

  it('keeps what was typed in the settings and not saved', async () => {
    const { failRefetch } = await showLoaded(() => <CompanySettings />);
    const [field] = screen.getAllByRole('textbox');
    if (field === undefined) throw new Error('The settings have text fields.');
    fireEvent.change(field, { target: { value: '0750 000 00 00' } });
    await failRefetch();
    expect(screen.getAllByRole<HTMLInputElement>('textbox')[0]?.value).toBe('0750 000 00 00');
  });

  it('keeps a list and says so when its next page fails, then loads it', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [entry] = (await api.staff.listActivity({}, FIRST_PAGE)).items;
    if (entry === undefined) throw new Error('The samples have activity.');
    vi.spyOn(api.staff, 'listActivity')
      .mockResolvedValueOnce({ items: [entry], nextCursor: 'next' })
      .mockRejectedValueOnce(new UplinkApiError('FORBIDDEN', 'No'))
      .mockResolvedValueOnce({ items: [{ ...entry, id: 'second' }], nextCursor: null });
    render(
      <TranslatorProvider locale="en" words={messages.en}>
        <UplinkApiProvider api={api}>
          <ActivityLog />
        </UplinkApiProvider>
      </TranslatorProvider>,
    );
    const more = await screen.findByRole(
      'button',
      { name: messages.en.dashboardActivity.more },
      { timeout: SLOW_MACHINE_MS },
    );
    const times = () => document.querySelectorAll('time').length;
    fireEvent.click(more);
    expect((await screen.findByRole('alert', {}, { timeout: SLOW_MACHINE_MS })).textContent).toBe(
      'That did not work',
    );
    expect(times()).toBe(1);
    fireEvent.click(more);
    await waitFor(
      () => {
        expect(times()).toBe(2);
      },
      { timeout: SLOW_MACHINE_MS },
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
