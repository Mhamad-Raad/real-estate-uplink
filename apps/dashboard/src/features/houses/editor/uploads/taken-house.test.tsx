import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createQueryClient,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { memberAs } from '../../testing';
import { HouseTab } from '../house-tab';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);

const CODE = 'UPL-0001';
const words = messages.en.dashboardUploads;
const GONE = messages.en.dashboardHouses.notFound.title;
const retryButton = () => screen.queryByRole('button', { name: messages.en.actions.retry });

/** A photographer with this house open on its photos, one of them on its way. */
const setup = async () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
  const member = (await api.staff.listTeam()).find(({ role }) => role === 'photographer');
  if (!house || !member) throw new Error('No sample house or photographer');
  const { id } = house;
  const assign = async (photographerId: string | null) => {
    const { version } = await api.staff.getListing(id);
    await api.staff.assignPhotographer(id, { version, photographerId });
  };
  await assign(member.id);
  const { staff, ...rest } = api.actingAs('photographer');
  const theirs = { ...rest, staff: { ...staff } };
  await staff.startMediaUpload(id, { kind: 'photo', contentType: 'image/jpeg', bytes: 8 });
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { staleTime: 60_000, retry: false } });
  const show = () =>
    render(
      <TranslatorProvider locale="en" words={messages.en}>
        <StaffRoleProvider staff={memberAs('photographer')}>
          <UplinkApiProvider api={theirs} queryClient={client}>
            <HouseTab code={CODE} tab="photos" />
          </UplinkApiProvider>
        </StaffRoleProvider>
      </TranslatorProvider>,
    );
  return {
    staff: theirs.staff,
    client,
    show,
    give: () => assign(member.id),
    take: () => assign(null),
    house: queryKeys.staff.listing(id),
    files: queryKeys.staff.listingMedia(id),
    tour: queryKeys.staff.tour(id),
  };
};

/** Answers after `ms`, and stops when the page no longer waits, as a request does. */
const slowly = async (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('stopped'));
    });
  });

describe('a house taken from the photographer who has it open', () => {
  it.each([
    { first: 'house', house: 50, list: 200, files: 350 },
    { first: 'list', house: 200, list: 50, files: 350 },
    { first: 'files', house: 200, list: 350, files: 50 },
  ])('leaves nothing in memory when the $first answers first', async (wait) => {
    const { staff, client, show, take, house, files, tour } = await setup();
    // Read earlier, on the tour's tab.
    client.setQueryData(tour, null);
    show();
    await screen.findByText(words.rows.unfinished);
    await take();
    const getListing = staff.getListing.bind(staff);
    const listListings = staff.listListings.bind(staff);
    const { listListingMedia } = staff;
    staff.getListing = async (id, options) => {
      await slowly(wait.house, options?.signal);
      return getListing(id, options);
    };
    staff.listListings = async (query, page, options) => {
      await slowly(wait.list, options?.signal);
      return listListings(query, page, options);
    };
    staff.listListingMedia = async (id, options) => {
      await slowly(wait.files, options?.signal);
      return listListingMedia(id, options);
    };
    void client.invalidateQueries();
    expect(await screen.findByText(GONE)).toBeTruthy();
    // Until every answer had its time to come.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(client.getQueryData(house)).toBeUndefined();
    expect(client.getQueryData(files)).toBeUndefined();
    expect(client.getQueryData(tour)).toBeUndefined();
  });

  it('shows the loading shape, not an old error, when it is given back', async () => {
    const { staff, client, show, take, give, house, files } = await setup();
    show();
    await screen.findByText(words.rows.unfinished);
    await take();
    await client.refetchQueries({ queryKey: files });
    await screen.findByText(GONE);
    await give();
    const { listListingMedia } = staff;
    const list = vi.fn<typeof listListingMedia>(async (id, options) => {
      await slowly(200, options?.signal);
      return listListingMedia(id, options);
    });
    staff.listListingMedia = list;
    await client.refetchQueries({ queryKey: queryKeys.staff.listings() });
    await client.refetchQueries({ queryKey: house });
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    expect(retryButton()).toBeNull();
    expect(await screen.findByText(words.rows.unfinished)).toBeTruthy();
  });
});

describe('files that did not load', () => {
  it('start with the loading shape again on the next visit', async () => {
    const { staff, show } = await setup();
    staff.listListingMedia = () => Promise.reject(new UplinkApiError('NETWORK', 'offline'));
    const { unmount } = show();
    await screen.findByRole('button', { name: messages.en.actions.retry });
    unmount();
    const list = vi.fn(() => new Promise<never>(() => undefined));
    staff.listListingMedia = list;
    show();
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    expect(retryButton()).toBeNull();
  });

  it('say on the button that they are asked for again, only when a person asked', async () => {
    const { staff, client, show, files } = await setup();
    staff.listListingMedia = () => Promise.reject(new UplinkApiError('NETWORK', 'offline'));
    show();
    const retry = await screen.findByRole('button', { name: messages.en.actions.retry });
    const list = vi.fn(() => new Promise<never>(() => undefined));
    staff.listListingMedia = list;
    void client.refetchQueries({ queryKey: files });
    await waitFor(() => {
      expect(list).toHaveBeenCalled();
    });
    expect(retry.getAttribute('aria-disabled')).toBeNull();
    retry.focus();
    fireEvent.click(retry);
    await waitFor(() => {
      expect(retry.getAttribute('aria-disabled')).toBe('true');
    });
    expect(document.activeElement).toBe(retry);
  });
});
