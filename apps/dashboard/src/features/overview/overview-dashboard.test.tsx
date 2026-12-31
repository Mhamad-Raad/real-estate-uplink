import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FIRST_PAGE, UplinkApiProvider } from '@uplink/api-client';
import type { ActivityEntry, Overview, Page } from '@uplink/contracts';
import { createSampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { messages } from '@uplink/i18n/messages';
import { OverviewDashboard } from './overview-dashboard';

type Initial = { initialOverview?: Overview; initialActivity?: Page<ActivityEntry> };

const show = (api = createSampleApi({ now: () => SAMPLE_EPOCH }), initial: Initial = {}) => {
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api}>
        <OverviewDashboard {...initial} />
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  return api;
};

describe('Overview', () => {
  it('shows the four numbers, the chart and the latest activity', async () => {
    show();
    const numbers = await screen.findByRole('list', { name: 'Numbers' });
    await within(numbers).findByText('16');
    expect(
      within(numbers)
        .getByRole('link', { name: /Published houses/ })
        .getAttribute('href'),
    ).toBe('/houses?status=published');
    expect(screen.getByRole('group', { name: 'Leads' })).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(14);
    expect(await screen.findByRole('heading', { name: 'Latest activity' })).toBeTruthy();
  });

  it('switches to views and to a table of the same days', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Views' }));
    expect(screen.getByRole('button', { name: 'Views' }).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByRole('group', { name: 'Views' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'As a table' }));
    const table = screen.getByRole('region', { name: 'Views' });
    // A header row and one row per day.
    expect(within(table).getAllByRole('row')).toHaveLength(15);
  });

  it('shows what the server loaded in the first render, with no loading state', async () => {
    const server = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [initialOverview, initialActivity] = await Promise.all([
      server.staff.getOverview(),
      server.staff.listActivity({}, FIRST_PAGE),
    ]);
    show(createSampleApi({ now: () => SAMPLE_EPOCH, latencyMs: 60_000 }), {
      initialOverview,
      initialActivity,
    });
    const numbers = screen.getByRole('list', { name: 'Numbers' });
    expect(within(numbers).getByText('16')).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(14);
    const activity = screen.getByRole('region', { name: 'Latest activity' });
    expect(activity.getAttribute('aria-busy')).toBeNull();
    expect(within(activity).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  it('offers a retry when the numbers cannot load', async () => {
    // A final error, so the hooks do not retry on their own first.
    const api = createSampleApi({ now: () => SAMPLE_EPOCH, failure: 'FORBIDDEN' });
    show(api);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(2);
    });
    const retries = screen.getAllByRole('button', { name: 'Try again' });
    api.controls.setFailure(null);
    for (const retry of retries) fireEvent.click(retry);
    expect(await screen.findByRole('list', { name: 'Numbers' })).toBeTruthy();
  });
});
