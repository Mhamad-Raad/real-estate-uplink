import { render, screen, waitFor } from '@testing-library/react';
import { useOverview, useStaffAreas } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { Overview, StaffArea } from '@uplink/contracts';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SampleNote } from '@/features/shell/sample-note';
import { TeamBoard } from '@/features/team/team-board';
import type { ApiMode } from '@/lib/api-config';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { DashboardApiProvider } from './api-provider';

let path = '/team';
vi.mock('next/navigation', () => ({ usePathname: () => path }));

const show = (mode: ApiMode, ui: ReactNode) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <DashboardApiProvider mode={mode}>
        <StaffRoleProvider staff={undefined}>{ui}</StaffRoleProvider>
      </DashboardApiProvider>
    </TranslatorProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pages still on samples beside the real API', () => {
  const NOTE = messages.en.dashboard.sampleNote;

  it.each([
    ['/overview', true],
    ['/submissions', true],
    ['/leads', true],
    ['/home-sections', true],
    ['/team', true],
    ['/activity', true],
    ['/houses', false],
    ['/areas', false],
    ['/settings', false],
  ])('%s says so: %s', (at, isSample) => {
    path = at;
    show('api', <SampleNote />);
    expect(screen.queryByText(NOTE) !== null).toBe(isSample);
  });

  it.each(['/tours', '/tours/UPL-0001'])('%s has real houses: only the tours are samples', (at) => {
    path = at;
    show('api', <SampleNote />);
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(screen.getByText(messages.en.dashboard.sampleToursNote)).toBeTruthy();
  });

  it('say nothing when everything is sample data', () => {
    path = '/team';
    show('sample', <SampleNote />);
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('send no invites', () => {
    const invite = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Invite someone' });
    const { unmount } = show('api', <TeamBoard />);
    expect(invite().disabled).toBe(true);
    unmount();
    show('sample', <TeamBoard />);
    expect(invite().disabled).toBe(false);
  });
});

const NewLeads = ({ initial }: { readonly initial: Overview }) => (
  <p>New leads: {useOverview(initial).data?.leads.new}</p>
);
const Areas = ({ initial }: { readonly initial: readonly StaffArea[] }) => (
  <p>Areas: {useStaffAreas({}, initial).data?.length}</p>
);

describe('what the server rendered', () => {
  it.each(['sample', 'api'] as const)(
    'from samples (%s) is shown first, then read again from this tab',
    async (mode) => {
      const overview = await createSampleApi().staff.getOverview();
      show(mode, <NewLeads initial={{ ...overview, leads: { ...overview.leads, new: 999 } }} />);
      expect(screen.getByText('New leads: 999')).toBeTruthy();
      await waitFor(() => {
        expect(screen.getByText(`New leads: ${String(overview.leads.new)}`)).toBeTruthy();
      });
    },
  );

  it('from the API is fresh, so it is not asked for twice', async () => {
    const ask = vi.fn(() => Promise.reject(new Error('not expected')));
    vi.stubGlobal('fetch', ask);
    show('api', <Areas initial={[]} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText('Areas: 0')).toBeTruthy();
    expect(ask).not.toHaveBeenCalled();
  });
});
