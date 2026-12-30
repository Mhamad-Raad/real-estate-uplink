import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  createQueryClient,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { StaffRole } from '@uplink/contracts';
import { createSamples, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { memberAs } from '../../testing';
import { writeOf } from '../form/listing-write';
import { HouseTab } from '../house-tab';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/houses/UPL-0001',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

// Radix measures its checkboxes and scrolls its lists; jsdom does neither.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.mocked(toast.success).mockClear();
});

const CODE = 'UPL-0001';
const words = messages.en.dashboardHouses.photographer;
const rebin = createSamples().team.find(({ role }) => role === 'photographer');
if (rebin === undefined) throw new Error('The samples have no photographer');

const sampleApi = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const show = (api: SampleApi, role: StaffRole = 'agent') => {
  const queryClient = createQueryClient();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffRoleProvider staff={memberAs(role)}>
        <UplinkApiProvider api={api} queryClient={queryClient}>
          <HouseTab code={CODE} tab="details" />
        </UplinkApiProvider>
      </StaffRoleProvider>
    </TranslatorProvider>,
  );
  return queryClient;
};

const houseOf = async (api: SampleApi) => {
  const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
  if (house === undefined) throw new Error(`No sample house ${CODE}`);
  return house;
};

const assign = async (api: SampleApi, photographerId: string | null) => {
  const { id, version } = await houseOf(api);
  return api.staff.assignPhotographer(id, { version, photographerId });
};

const switchOff = async (api: SampleApi) => {
  const member = (await api.staff.listTeam()).find(({ id }) => id === rebin.id);
  await api.staff.updateStaff(rebin.id, {
    version: member?.version ?? 0,
    role: 'photographer',
    isActive: false,
  });
};

const choice = () => screen.findByRole('combobox', { name: words.label });
const open = async () => {
  fireEvent.keyDown(await choice(), { key: 'Enter' });
  return screen.findByRole('listbox');
};
const pick = async (name: string) => {
  fireEvent.keyDown(within(await open()).getByRole('option', { name }), { key: 'Enter' });
};

/** Someone else saves the house's details. */
const saveElsewhere = async (api: SampleApi) => {
  const house = await houseOf(api);
  const listing = { ...writeOf(house), title: { ...house.title, en: 'Changed elsewhere' } };
  await api.staff.saveListing(house.id, { version: house.version, listing });
};

describe('the photographer of a house', () => {
  it('is picked from the active photographers and saved at once', async () => {
    const api = sampleApi();
    show(api);
    const options = within(await open()).getAllByRole('option');
    expect(options.map(({ textContent }) => textContent)).toEqual([words.nobody, rebin.name]);
    fireEvent.keyDown(screen.getByRole('option', { name: rebin.name }), { key: 'Enter' });
    await waitFor(async () => {
      expect((await houseOf(api)).photographerId).toBe(rebin.id);
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.saved);
    });
    expect((await choice()).textContent).toBe(rebin.name);

    await pick(words.nobody);
    await waitFor(async () => {
      expect((await houseOf(api)).photographerId).toBeNull();
    });
  });

  it('leaves what is typed on the tab alone, and that still saves', async () => {
    const api = sampleApi();
    show(api);
    const size = messages.en.dashboardHouses.details.size;
    const field = await screen.findByRole<HTMLInputElement>('textbox', { name: size });
    fireEvent.change(field, { target: { value: '321' } });
    await pick(rebin.name);
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.saved);
    });
    expect(field.value).toBe('321');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => {
      expect((await houseOf(api)).facts.sizeM2).toBe(321);
    });
    expect((await houseOf(api)).photographerId).toBe(rebin.id);
  });

  it('is saved onto a house someone else saved meanwhile', async () => {
    const api = sampleApi();
    show(api);
    await choice();
    await saveElsewhere(api);
    await pick(rebin.name);
    await waitFor(async () => {
      expect((await houseOf(api)).photographerId).toBe(rebin.id);
    });
    expect((await houseOf(api)).title.en).toBe('Changed elsewhere');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not undo a photographer someone else picked meanwhile', async () => {
    const api = sampleApi();
    await assign(api, rebin.id);
    show(api);
    await choice();
    await assign(api, null);
    const other = { ...rebin, id: '00000000-0000-7000-8000-0000000000bb' };
    vi.spyOn(api.staff, 'listHousePhotographers').mockResolvedValue([
      { id: other.id, name: 'Someone Else', isAvailable: true },
    ]);
    const house = await houseOf(api);
    vi.spyOn(api.staff, 'getListing').mockResolvedValue({ ...house, photographerId: other.id });
    const save = vi.spyOn(api.staff, 'assignPhotographer');
    await pick(words.nobody);
    expect((await screen.findByRole('alert')).textContent).toBe(
      messages.en.dashboardHouses.statusBar.conflict,
    );
    expect(save).toHaveBeenCalledTimes(1);
    await waitFor(async () => {
      expect((await choice()).textContent).toBe('Someone Else');
    });
  });

  it('says so when they were switched off a moment before', async () => {
    const api = sampleApi();
    show(api);
    const list = await open();
    await switchOff(api);
    fireEvent.keyDown(within(list).getByRole('option', { name: rebin.name }), { key: 'Enter' });
    expect((await screen.findByRole('alert')).textContent).toBe(
      messages.en.dashboardHouses.errors.photographer_unavailable,
    );
    expect((await choice()).textContent).toBe(words.nobody);
    await waitFor(async () => {
      expect(within(await open()).queryByRole('option', { name: rebin.name })).toBeNull();
    });
  });

  it('stays named, with a note, once they can no longer take houses', async () => {
    const api = sampleApi();
    await assign(api, rebin.id);
    await switchOff(api);
    show(api);
    await waitFor(async () => {
      expect((await choice()).textContent).toContain(rebin.name);
    });
    expect(screen.getByText(words.unavailable)).toBeTruthy();
  });

  it('is only named for a role that cannot pick one', async () => {
    const api = sampleApi();
    await assign(api, rebin.id);
    show(api.actingAs('viewer'), 'viewer');
    expect(await screen.findByText(rebin.name)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: words.label })).toBeNull();
  });

  it('no longer sees a house taken from them while its page is open', async () => {
    const api = sampleApi();
    const { id } = await assign(api, rebin.id);
    const client = show(api.actingAs('photographer'), 'photographer');
    const size = messages.en.dashboardHouses.details.size;
    expect(await screen.findByRole('textbox', { name: size })).toBeTruthy();
    await assign(api, null);
    await client.refetchQueries({ queryKey: queryKeys.staff.listing(id), exact: true });
    expect(await screen.findByText(messages.en.dashboardHouses.notFound.title)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: size })).toBeNull();
  });

  it('offers a retry when the names do not load', async () => {
    const api = sampleApi();
    vi.spyOn(api.staff, 'listHousePhotographers').mockRejectedValueOnce(
      new UplinkApiError('NOT_FOUND', 'Not read'),
    );
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await choice()).toBeTruthy();
  });
});
