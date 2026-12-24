import { fireEvent, render, screen, within } from '@testing-library/react';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { messages } from '@uplink/i18n/messages';
import { HousesTable } from './houses-table';

const url = vi.hoisted(() => ({ search: '' }));
const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/houses',
  useRouter: () => ({ replace, push: vi.fn() }),
}));

const show = (api: SampleApi, search = '') => {
  url.search = search;
  return render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api} queryClient={createQueryClient()}>
        <HousesTable locale="en" />
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
};

const sampleApi = () => createSampleApi({ now: () => SAMPLE_EPOCH });
const codesShown = () =>
  within(screen.getByRole('region', { name: 'Houses' }))
    .getAllByRole('link')
    .map((link) => link.textContent.replace(/[\u2066-\u2069]/g, ''));

describe('houses table', () => {
  beforeEach(() => {
    replace.mockReset();
  });

  it('shows the loading shape, then every house, newest change first', async () => {
    show(sampleApi());
    expect(screen.getByRole('status').textContent).toBe('Loading');
    expect(await screen.findByRole('region', { name: 'Houses' })).toBeTruthy();
    expect(codesShown()).toHaveLength(20);
    expect(screen.getByText('Houses 1 to 20')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next page' }).hasAttribute('disabled')).toBe(true);
    const updated = screen.getByRole('button', { name: 'Sort by Last change' }).closest('th');
    expect(updated?.getAttribute('aria-sort')).toBe('descending');
  });

  it('sorts by code through the URL', async () => {
    show(sampleApi(), 'sort=code_asc');
    await screen.findByRole('region', { name: 'Houses' });
    expect(codesShown()).toEqual([...codesShown()].sort());
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Code' }));
    expect(replace).toHaveBeenCalledWith('/houses?sort=code_desc', { scroll: false });
  });

  it('filters through the URL and offers to clear when nothing matches', async () => {
    show(sampleApi(), 'q=nothing-like-this');
    expect(await screen.findByText('No houses match these filters')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0] ?? document.body);
    expect(replace).toHaveBeenCalledWith('/houses', { scroll: false });
  });

  it('shows only rentals for the rent filter', async () => {
    show(sampleApi(), 'deal=rent');
    await screen.findByRole('region', { name: 'Houses' });
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(within(row).getByText('For rent')).toBeTruthy();
  });

  it('says when the houses could not load, and tries again', async () => {
    const api = sampleApi();
    api.controls.setFailure('FORBIDDEN');
    show(api);
    expect(await screen.findByRole('alert')).toBeTruthy();
    api.controls.setFailure(null);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Houses' })).toBeTruthy();
  });
});
