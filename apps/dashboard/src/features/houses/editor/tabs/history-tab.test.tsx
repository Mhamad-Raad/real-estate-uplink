import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  createQueryClient,
  UplinkApiError,
  UplinkApiProvider,
  useSetListingPrices,
} from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { ListingHistoryEntry, StaffListing } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import type { Locale } from '@uplink/i18n';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { HistoryTab } from './history-tab';

const sampleApi = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const houseIn = async (api: SampleApi): Promise<StaffListing> => {
  const [house] = (await api.staff.listListings({ code: 'UPL-0001' }, {})).items;
  if (house === undefined) throw new Error('The samples have UPL-0001.');
  return house;
};

const show = (api: SampleApi, listing: StaffListing, locale: Locale = 'en', beside?: ReactNode) =>
  render(
    <TranslatorProvider locale={locale} words={messages[locale]}>
      <UplinkApiProvider api={api} queryClient={createQueryClient()}>
        <HistoryTab listing={listing} />
        {beside}
      </UplinkApiProvider>
    </TranslatorProvider>,
  );

const entry = (rest: Partial<ListingHistoryEntry>): ListingHistoryEntry => ({
  id: 1,
  actor: { id: '00000000-0000-7000-8000-000000000001', name: 'Sample Agent' },
  action: 'update',
  changes: [],
  at: '2026-12-24T10:00:00.000Z',
  ...rest,
});

const withEntries = (api: SampleApi, items: ListingHistoryEntry[]) =>
  vi.spyOn(api.staff, 'listListingHistory').mockResolvedValue({ items, nextCursor: null });

describe('the History tab', () => {
  it("reads the house's own history, never the sample activity log", async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    const log = vi.spyOn(api.staff, 'listActivity');
    const history = vi.spyOn(api.staff, 'listListingHistory');
    show(api, house);
    expect(await screen.findByRole('heading', { name: 'House history' })).toBeTruthy();
    expect(history.mock.calls[0]?.[0]).toBe(house.id);
    expect(log).not.toHaveBeenCalled();
  });

  it('tells who changed what, with the values of the status and prices only', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    withEntries(api, [
      entry({
        id: 3,
        action: 'change_status',
        changes: [{ field: 'status', before: 'draft', after: 'in_review' }],
      }),
      entry({
        id: 2,
        changes: [
          {
            field: 'ours',
            before: { amount: 14_500_000, currency: 'USD' },
            after: { amount: 14_000_000, currency: 'USD' },
          },
          { field: 'owner' },
          { field: 'title' },
        ],
      }),
      entry({ id: 1, actor: null, changes: [{ field: 'agreement' }] }),
    ]);
    show(api, house);
    await screen.findByRole('heading', { name: 'House history' });
    const [moved, edited, system] = screen.getAllByText(/^(Status changed|Edited)$/);
    const row = (title: HTMLElement | undefined) => {
      const item = title?.closest('li');
      if (!item) throw new Error('No such entry');
      return within(item);
    };
    expect(row(moved).getByText('Status: from Draft to In review')).toBeTruthy();
    expect(row(moved).getByText('by Sample Agent')).toBeTruthy();
    expect(row(moved).getByText(/24 December 2026, .*13:00/)).toBeTruthy();
    expect(row(edited).getByText(/^Our price: from .*145,000.* to .*140,000/)).toBeTruthy();
    expect(row(edited).getByText('Changed: Owner, Title')).toBeTruthy();
    expect(row(system).getByText('done by the system')).toBeTruthy();
    expect(row(system).getByText('Changed: Owner agreement')).toBeTruthy();
  });

  it('speaks Kurdish', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    withEntries(api, [entry({ changes: [{ field: 'owner' }, { field: 'title' }] })]);
    show(api, house, 'ckb');
    expect(await screen.findByText('گۆڕدرا: خاوەن، ناونیشان')).toBeTruthy();
  });

  it('adds older changes a page at a time', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    const read = vi
      .spyOn(api.staff, 'listListingHistory')
      .mockResolvedValueOnce({ items: [entry({ id: 2 })], nextCursor: 'older' })
      .mockResolvedValueOnce({ items: [entry({ id: 1, action: 'create' })], nextCursor: null });
    show(api, house);
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Created')).toBeTruthy();
    expect(screen.getByText('Edited')).toBeTruthy();
    expect(read.mock.calls[1]?.[1]).toMatchObject({ cursor: 'older' });
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('offers older changes when the newest page has none to show', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    vi.spyOn(api.staff, 'listListingHistory')
      .mockResolvedValueOnce({ items: [], nextCursor: 'older' })
      .mockResolvedValueOnce({ items: [entry({ action: 'create' })], nextCursor: null });
    show(api, house);
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Created')).toBeTruthy();
  });

  it('shows its skeleton, then an error that can be tried again', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    const read = vi
      .spyOn(api.staff, 'listListingHistory')
      .mockRejectedValueOnce(new UplinkApiError('FORBIDDEN', 'Not read'));
    show(api, house);
    expect(document.querySelector('[aria-busy]')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'House history' })).toBeTruthy();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('shows a price saved on the page without being opened again', async () => {
    const api = sampleApi();
    const house = await houseIn(api);
    const SavePrice = () => {
      const setPrices = useSetListingPrices(house.id);
      const price = { ...house.price, ours: 100_000 };
      const save = () => {
        setPrices.mutate({ version: house.version, price });
      };
      return <button onClick={save}>Save a price</button>;
    };
    show(api, house, 'en', <SavePrice />);
    await screen.findByRole('heading', { name: 'House history' });
    expect(screen.queryByText('Price changed')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save a price' }));
    expect(await screen.findByText('Price changed')).toBeTruthy();
  });
});
