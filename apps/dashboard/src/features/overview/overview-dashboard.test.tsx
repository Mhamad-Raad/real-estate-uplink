import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { OverviewDashboard } from './overview-dashboard';

const show = (api = createSampleApi({ now: () => SAMPLE_EPOCH })) => {
  render(
    <TranslatorProvider locale="en">
      <UplinkApiProvider api={api}>
        <OverviewDashboard />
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
    ).toBe('/houses');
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
