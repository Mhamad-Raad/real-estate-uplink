import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
import { EditorStatus } from '../status-bar';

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

// A busy machine can take longer than the default second to draw an answer.
configure({ asyncUtilTimeout: 10_000 });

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
          <EditorStatus code={CODE} />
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

/** Always on the page, so screen readers hear it change. */
const savingNote = () =>
  within(screen.getByRole('region', { name: words.label })).getByRole('status');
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
    expect(screen.queryByText(messages.en.dashboardHouses.statusBar.label)).toBeNull();
  });

  it('stays away from them when the next read fails in another way', async () => {
    const api = sampleApi();
    const { id } = await assign(api, rebin.id);
    const reader = api.actingAs('photographer');
    const client = show(reader, 'photographer');
    const size = messages.en.dashboardHouses.details.size;
    await screen.findByRole('textbox', { name: size });
    const read = () =>
      client.refetchQueries({ queryKey: queryKeys.staff.listing(id), exact: true });
    await assign(api, null);
    await read();
    await screen.findByText(messages.en.dashboardHouses.notFound.title);

    const proxy = new UplinkApiError('FORBIDDEN', 'The API answered 403');
    const get = vi.spyOn(reader.staff, 'getListing').mockRejectedValue(proxy);
    await read();
    await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('textbox', { name: size })).toBeNull();

    get.mockRestore();
    await assign(api, rebin.id);
    await read();
    expect(await screen.findByRole('textbox', { name: size })).toBeTruthy();
  });

  it('does not bring an old trouble back once the choice was seen on the house', async () => {
    const api = sampleApi();
    const answer = api.staff.assignPhotographer.bind(api.staff);
    vi.spyOn(api.staff, 'assignPhotographer').mockImplementationOnce(async (...sent) => {
      await answer(...sent);
      throw new UplinkApiError('NETWORK', 'No connection');
    });
    const client = show(api);
    await pick(rebin.name);
    await waitFor(async () => {
      expect(savingNote().textContent).toBe('');
      expect((await choice()).textContent).toBe(rebin.name);
    });
    const { id } = await assign(api, null);
    await client.refetchQueries({ queryKey: queryKeys.staff.listing(id), exact: true });
    await waitFor(async () => {
      expect((await choice()).textContent).toBe(words.nobody);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('leaves a saved form alone when a read from before the save arrives late', async () => {
    const api = sampleApi();
    show(api);
    const size = messages.en.dashboardHouses.details.size;
    const field = await screen.findByRole<HTMLInputElement>('textbox', { name: size });
    fireEvent.change(field, { target: { value: '321' } });
    const old = await houseOf(api);
    const held = Promise.withResolvers<undefined>();
    vi.spyOn(api.staff, 'getListing').mockImplementationOnce(() => held.promise.then(() => old));
    vi.spyOn(api.staff, 'assignPhotographer').mockRejectedValueOnce(
      new UplinkApiError('NETWORK', 'No connection'),
    );
    await pick(rebin.name);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(messages.en.dashboardHouses.save.saved);
    });
    held.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(field.value).toBe('321');
  });

  it.each<[StaffRole, string | undefined]>([
    ['agent', 'from-the-api'],
    ['photographer', undefined],
  ])(
    'keeps the page of an %s when a read is refused with request id %s',
    async (role, requestId) => {
      const api = sampleApi();
      const { id } = await assign(api, rebin.id);
      const reader = api.actingAs(role);
      const client = show(reader, role);
      const size = messages.en.dashboardHouses.details.size;
      const field = await screen.findByRole<HTMLInputElement>('textbox', { name: size });
      if (role === 'agent') fireEvent.change(field, { target: { value: '321' } });
      const shown = field.value;
      // Without a request id it is not the API's answer, but the page of a proxy or a firewall.
      const refusal = new UplinkApiError('FORBIDDEN', 'No', { ...(requestId && { requestId }) });
      vi.spyOn(reader.staff, 'getListing').mockRejectedValue(refusal);
      await client.refetchQueries({ queryKey: queryKeys.staff.listing(id), exact: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(client.getQueryState(queryKeys.staff.listing(id))?.error).toBe(refusal);
      expect(field.isConnected).toBe(true);
      expect(field.value).toBe(shown);
    },
  );

  it('is shown as being saved, and a second pick waits', async () => {
    const api = sampleApi();
    const answer = api.staff.assignPhotographer.bind(api.staff);
    const held = Promise.withResolvers<undefined>();
    const save = vi
      .spyOn(api.staff, 'assignPhotographer')
      .mockImplementation((...sent) => held.promise.then(() => answer(...sent)));
    show(api);
    await pick(rebin.name);
    await waitFor(() => {
      expect(savingNote().textContent).toBe(words.saving);
    });
    const field = await choice();
    expect(field.getAttribute('aria-disabled')).toBe('true');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.queryByRole('listbox')).toBeNull();
    held.resolve(undefined);
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.saved);
    });
    await waitFor(() => {
      expect(savingNote().textContent).toBe('');
    });
    expect((await choice()).getAttribute('aria-disabled')).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(save).toHaveBeenCalledOnce();
  });

  it('is put back at once when the API is down', async () => {
    const api = sampleApi();
    show(api);
    await choice();
    const down = new UplinkApiError('NETWORK', 'No connection');
    vi.spyOn(api.staff, 'assignPhotographer').mockRejectedValue(down);
    vi.spyOn(api.staff, 'listHousePhotographers').mockRejectedValue(down);
    vi.spyOn(api.staff, 'getListing').mockRejectedValue(down);
    await pick(rebin.name);
    // Reads retry for 7 seconds; the person hears about the save long before that.
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 });
    expect(alert.textContent).toBe(messages.en.dashboardHouses.save.failed);
    expect((await choice()).textContent).toBe(words.nobody);
  });

  it('is not left waiting while the browser is offline', async () => {
    const api = sampleApi();
    show(api);
    await choice();
    const down = new UplinkApiError('NETWORK', 'No connection');
    vi.spyOn(api.staff, 'assignPhotographer').mockRejectedValue(down);
    fireEvent(window, new Event('offline'));
    try {
      await pick(rebin.name);
      const alert = await screen.findByRole('alert', {}, { timeout: 3000 });
      expect(alert.textContent).toBe(messages.en.dashboardHouses.save.failed);
    } finally {
      fireEvent(window, new Event('online'));
    }
  });

  it('shows what was saved when only the answer was lost', async () => {
    const api = sampleApi();
    const answer = api.staff.assignPhotographer.bind(api.staff);
    vi.spyOn(api.staff, 'assignPhotographer').mockImplementationOnce(async (...sent) => {
      await answer(...sent);
      throw new UplinkApiError('NETWORK', 'No connection');
    });
    show(api);
    await pick(rebin.name);
    await waitFor(async () => {
      expect(savingNote().textContent).toBe('');
      expect((await choice()).textContent).toBe(rebin.name);
    });
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('is saved when someone else picked the same one meanwhile', async () => {
    const api = sampleApi();
    show(api);
    await choice();
    await assign(api, rebin.id);
    await pick(rebin.name);
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.saved);
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect((await choice()).textContent).toBe(rebin.name);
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
