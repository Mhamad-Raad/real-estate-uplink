import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createQueryClient,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { ListingWrite, StaffListing, StaffRole } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { messages } from '@uplink/i18n/messages';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import type { EditorTab } from '../editor-tabs';
import { memberAs } from '../testing';
import { writeOf } from './form/listing-write';
import { HouseTab } from './house-tab';
import { EditorStatus } from './status-bar';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/houses/UPL-0001',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

// Radix checkboxes in a form measure themselves; jsdom has no ResizeObserver.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);

const sampleApi = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const show = (api: SampleApi, tab: EditorTab, code = 'UPL-0001', role: StaffRole = 'owner') => {
  const queryClient = createQueryClient();
  const { unmount } = render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffRoleProvider staff={memberAs(role)}>
        <UplinkApiProvider api={api} queryClient={queryClient}>
          <EditorStatus code={code} />
          <HouseTab code={code} tab={tab} />
        </UplinkApiProvider>
      </StaffRoleProvider>
    </TranslatorProvider>,
  );
  /** What a window focus does after a minute: read the house again. */
  const refetch = async (id: string) => {
    await queryClient.refetchQueries({ queryKey: queryKeys.staff.listing(id) });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  return { refetch, unmount };
};

const CONFLICT = 'Someone else saved this house first';

const houseOf = async (api: SampleApi, code: string) => {
  const [house] = (await api.staff.listListings({ code }, {})).items;
  if (!house) throw new Error(`No sample house ${code}.`);
  return house;
};

const kurdishTitle = async () => {
  const [field] = await screen.findAllByRole('textbox', { name: 'Title' });
  if (!(field instanceof HTMLInputElement)) throw new Error('No Kurdish title field.');
  return field;
};

/** Someone else saves the house, starting from what is stored now. */
const saveElsewhere = async (
  api: SampleApi,
  change: (house: StaffListing) => Partial<ListingWrite>,
) => {
  const house = await houseOf(api, 'UPL-0001');
  await api.staff.saveListing(house.id, {
    version: house.version,
    listing: { ...writeOf(house), ...change(house) },
  });
  return house.id;
};

describe('house editor tab', () => {
  it('shows the owner section only to roles that get the owner', async () => {
    const asRole = (actAs: 'agent' | 'viewer') =>
      createSampleApi({ now: () => SAMPLE_EPOCH, actAs });
    const { unmount } = show(asRole('agent'), 'details');
    const owner = messages.en.dashboardHouses.details.ownerName;
    expect(await screen.findByRole('textbox', { name: owner })).toBeTruthy();
    unmount();
    show(asRole('viewer'), 'details');
    const size = messages.en.dashboardHouses.details.size;
    expect(await screen.findByRole('textbox', { name: size })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: owner })).toBeNull();
  });

  it('shows a broken price rule on its field and saves a valid price', async () => {
    const api = sampleApi();
    show(api, 'prices');
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    fireEvent.change(ours, { target: { value: '999999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Our price cannot be above the official price.')).toBeTruthy();
    expect(ours.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(ours, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => {
      expect((await houseOf(api, 'UPL-0001')).price.ours).toBe(100_000);
    });
  });

  it('says when someone else saved first, and reloads their version', async () => {
    const api = sampleApi();
    show(api, 'translations');
    const title = await kurdishTitle();
    await saveElsewhere(api, () => ({ title: { ckb: 'ناوی کەسێکی تر' } }));
    fireEvent.change(title, { target: { value: 'ناوی من' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(CONFLICT)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(async () => {
      expect((await kurdishTitle()).value).toBe('ناوی کەسێکی تر');
    });
    expect(screen.queryByText(CONFLICT)).toBeNull();
  });

  it('does not save over a change that arrived while editing', async () => {
    const api = sampleApi();
    const { refetch } = show(api, 'translations');
    const title = await kurdishTitle();
    fireEvent.change(title, { target: { value: 'ناوی من' } });
    const id = await saveElsewhere(api, () => ({ title: { ckb: 'ناوی کەسێکی تر' } }));
    await refetch(id);
    expect(await screen.findByText(CONFLICT)).toBeTruthy();
    expect(title.value).toBe('ناوی من');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText(CONFLICT);
    expect((await houseOf(api, 'UPL-0001')).title.ckb).toBe('ناوی کەسێکی تر');
  });

  it('keeps editing through a save on another tab', async () => {
    const api = sampleApi();
    const { refetch } = show(api, 'translations');
    const title = await kurdishTitle();
    fireEvent.change(title, { target: { value: 'ناوی من' } });
    const id = await saveElsewhere(api, ({ price }) => ({
      price: { ...price, ours: price.ours - 100 },
    }));
    await refetch(id);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => {
      expect((await houseOf(api, 'UPL-0001')).title.ckb).toBe('ناوی من');
    });
    expect(screen.queryByText(CONFLICT)).toBeNull();
  });

  it('saves this tab once more onto a newer house, keeping its other changes', async () => {
    const api = sampleApi();
    show(api, 'prices');
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    await saveElsewhere(api, () => ({ title: { ckb: 'ناوی کەسێکی تر' } }));
    fireEvent.change(ours, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => {
      expect((await houseOf(api, 'UPL-0001')).price.ours).toBe(100_000);
    });
    expect((await houseOf(api, 'UPL-0001')).title.ckb).toBe('ناوی کەسێکی تر');
    expect(screen.queryByText(CONFLICT)).toBeNull();
  });

  it('says an emptied price is needed', async () => {
    show(sampleApi(), 'prices');
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    fireEvent.change(ours, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('This field is needed.')).toBeTruthy();
  });

  it('says a code that is not a house was not found', async () => {
    show(sampleApi(), 'details', 'UPL-9999');
    expect(await screen.findByText('We could not find this house')).toBeTruthy();
  });

  it('offers a retry when the house does not load', async () => {
    const api = sampleApi();
    api.controls.setFailure('FORBIDDEN');
    show(api, 'details');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    api.controls.setFailure(null);
    fireEvent.click(retry);
    expect(await screen.findByRole('form', { name: 'About the house' })).toBeTruthy();
  });

  it('lists what is missing before a house can be published', async () => {
    const api = sampleApi();
    show(api, 'history', 'UPL-0010');
    fireEvent.pointerDown(await screen.findByRole('button', { name: 'Change status' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Make it In review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    await waitFor(async () => {
      expect((await houseOf(api, 'UPL-0010')).status).toBe('in_review');
    });
    expect(await screen.findByText('Not ready to publish yet:')).toBeTruthy();
    expect(screen.getByText('Add the owner agreement')).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith('Status changed to In review');
  });

  it('reads the house again when its status was changed elsewhere first', async () => {
    const api = sampleApi();
    show(api, 'history', 'UPL-0010');
    fireEvent.pointerDown(await screen.findByRole('button', { name: 'Change status' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Make it In review' }));
    const house = await houseOf(api, 'UPL-0010');
    // A save that changes nothing saves nothing, so the other person changes the title.
    const listing = { ...writeOf(house), title: { ...house.title, en: 'Changed elsewhere' } };
    await api.staff.saveListing(house.id, { version: house.version, listing });
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    expect(await screen.findByText(/Their changes are loaded now/)).toBeTruthy();
    const change = screen.getByRole('button', { name: 'Change' });
    await waitFor(() => {
      expect(change.getAttribute('aria-disabled')).toBeNull();
    });
    fireEvent.click(change);
    await waitFor(async () => {
      expect((await houseOf(api, 'UPL-0010')).status).toBe('in_review');
    });
  });

  it('names the rule a refused save broke, and keeps what was typed', async () => {
    const api = sampleApi();
    show(api, 'prices', 'UPL-0010');
    const ours = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Price through us' });
    const refusal = { details: { problems: ['deal_locked'] } };
    vi.spyOn(api.staff, 'saveListing').mockRejectedValue(
      new UplinkApiError('LISTING_PRICE_INVALID', 'Refused', refusal),
    );
    fireEvent.change(ours, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('A sold or rented house cannot change between sale and rent.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
    expect(ours.value).toBe('1000');
  });

  it('does not say nothing changed under the prices of a house just added', async () => {
    const api = sampleApi();
    const listing = { ...writeOf(await houseOf(api, 'UPL-0001')), featured: null };
    const house = await api.staff.createListing(listing, {
      idempotencyKey: 'a-key-for-one-new-house',
    });
    // As on the real API: the log is still the samples' and knows no real house.
    vi.spyOn(api.staff, 'listActivity').mockResolvedValue({ items: [], nextCursor: null });
    show(api, 'history', house.code);
    expect(await screen.findByText('Price history')).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('[aria-busy]')).toBeNull();
    });
    expect(screen.queryByText('Nothing has changed yet')).toBeNull();
  });

  it('does not say nothing changed when the prices could not be read', async () => {
    const api = sampleApi();
    const listing = { ...writeOf(await houseOf(api, 'UPL-0001')), featured: null };
    const house = await api.staff.createListing(listing, {
      idempotencyKey: 'a-key-for-one-new-house',
    });
    vi.spyOn(api.staff, 'listActivity').mockResolvedValue({ items: [], nextCursor: null });
    vi.spyOn(api.staff, 'listListingPrices').mockRejectedValue(
      new UplinkApiError('FORBIDDEN', 'Not read'),
    );
    show(api, 'history', house.code);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('[aria-busy]')).toBeNull();
    });
    expect(screen.queryByText('Nothing has changed yet')).toBeNull();
  });

  it('says when the API does not let this role save', async () => {
    const api = sampleApi();
    show(api, 'prices');
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    api.controls.setFailure('FORBIDDEN');
    fireEvent.change(ours, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Your role cannot change this house.')).toBeTruthy();
  });

  it('lets a viewer look, with no way to save or change the status', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH, actAs: 'viewer' });
    const { unmount } = show(api, 'prices', 'UPL-0010', 'viewer');
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    expect(ours.matches(':disabled')).toBe(true);
    expect(screen.getByText(messages.en.dashboardHouses.readOnly)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change status' })).toBeNull();
    unmount();
    show(api, 'photos', 'UPL-0001', 'viewer');
    expect(await screen.findByRole('img', { name: /^Photo 1 of/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Move photo 1' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save order' })).toBeNull();
  });

  it('leaves publishing to the owner and admins', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH, actAs: 'agent' });
    const house = await houseOf(api, 'UPL-0010');
    await api.staff.changeListingStatus(house.id, { version: house.version, status: 'in_review' });
    show(api, 'history', 'UPL-0010', 'agent');
    expect(await screen.findByText('The owner or an admin takes the next step.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change status' })).toBeNull();
  });

  it('lists the price changes the API kept', async () => {
    const api = sampleApi();
    const { id, version, price } = await houseOf(api, 'UPL-0001');
    await api.staff.setListingPrices(id, { version, price: { ...price, ours: 100_000 } });
    show(api, 'history');
    expect(await screen.findByRole('heading', { name: 'Price history' })).toBeTruthy();
    expect(screen.getAllByText(/to .?\$1,000/).length).toBeGreaterThan(0);
  });

  it('never says nothing changed for an edited house the log does not hold', async () => {
    const api = sampleApi();
    const { id, version, price } = await houseOf(api, 'UPL-0001');
    await api.staff.setListingPrices(id, { version, price: { ...price, ours: 100_000 } });
    vi.spyOn(api.staff, 'listActivity').mockResolvedValue({ items: [], nextCursor: null });
    show(api, 'history');
    expect(await screen.findByText(/Only price changes are shown for now/)).toBeTruthy();
    expect(screen.queryByText('Nothing has changed yet')).toBeNull();
  });
});

describe('offline', () => {
  const goOffline = (api: SampleApi) => {
    api.controls.setFailure('NETWORK');
    fireEvent(window, new Event('offline'));
  };
  afterEach(() => {
    fireEvent(window, new Event('online'));
  });

  it('says at once that a save did not work, and keeps what was typed', async () => {
    const api = sampleApi();
    show(api, 'translations');
    const title = await kurdishTitle();
    fireEvent.change(title, { target: { value: 'Mine' } });
    goOffline(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
    await screen.findByText(messages.en.dashboardHouses.save.failed);
    expect(title.value).toBe('Mine');
  });

  it('says it in the status question too, which can be tried again or closed', async () => {
    const api = sampleApi();
    show(api, 'details', 'UPL-0010');
    fireEvent.keyDown(await screen.findByRole('button', { name: 'Change status' }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Make it In review' }));
    goOffline(api);
    const words = messages.en.dashboardHouses;
    fireEvent.click(await screen.findByRole('button', { name: words.statusBar.confirm }));
    await screen.findByText(words.save.failed);
    fireEvent.click(screen.getByRole('button', { name: messages.en.actions.cancel }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
