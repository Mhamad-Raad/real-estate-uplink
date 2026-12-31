import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { StaffHomeSection, StaffLead } from '@uplink/contracts';
import { sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FIRST_PAGE,
  queryKeys,
  UplinkApiProvider,
  useChangeListingStatus,
  useChangeTourStatus,
  useCreateArea,
  useForgetAnswers,
  useHomeSections,
  useReorderHomeSections,
  useSaveHomeSection,
  useSettings,
  useStaffAreas,
  useStaffLead,
  useStaffLeads,
  useStaffListing,
  useStaffSubmissions,
  useStaffTour,
  useTeam,
  useUpdateLead,
  useUpdateSettings,
  useUpdateStaff,
  useUpdateSubmission,
} from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const setup = () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={client}>
      {children}
    </UplinkApiProvider>
  );
  /** From here on nothing that is read again ever answers. */
  const hangReads = () => {
    const hang = () => new Promise<never>(() => undefined);
    Object.assign(api.staff, {
      ...{ getListing: hang, listListings: hang, getTour: hang, listAreas: hang, listTeam: hang },
      ...{ listLeads: hang, getLead: hang, listSubmissions: hang, getSubmission: hang },
      ...{ listHomeSections: hang, getSettings: hang, getOverview: hang, listActivity: hang },
    });
  };
  return { api, client, wrapper, hangReads };
};

const firstOf = <Item,>(items: readonly Item[] | undefined): Item => {
  const item = items?.[0];
  if (item === undefined) throw new Error('The samples have one.');
  return item;
};

const status = (lead: StaffLead, next: StaffLead['status']) => ({
  version: lead.version,
  status: next,
  assignedTo: lead.assignedTo,
  notes: lead.notes ?? null,
});
const without = <From extends object, Name extends keyof From>(
  from: From,
  ...names: readonly Name[]
) =>
  Object.fromEntries(
    Object.entries(from).filter(([name]) => !names.some((left) => left === name)),
  ) as Omit<From, Name>;
const writeOf = (section: StaffHomeSection) =>
  without(section, 'id', 'sortOrder', 'version', 'updatedAt');

describe('a save whose lists never answer again', () => {
  it('ends for a lead, so two quick changes make no conflict', async () => {
    const { api, wrapper, hangReads } = setup();
    const { id } = firstOf((await api.staff.listLeads({}, FIRST_PAGE)).items);
    const { result } = renderHook(
      () => ({ lead: useStaffLead(id), list: useStaffLeads({}), update: useUpdateLead(id) }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.lead.isSuccess && result.current.list.isSuccess).toBe(true);
    });
    hangReads();
    const inList = () =>
      result.current.list.data?.pages.flatMap(({ items }) => items).find((item) => item.id === id);
    for (const next of ['contacted', 'won'] as const) {
      const open = result.current.lead.data;
      if (!open) throw new Error('The lead is open.');
      await act(() => result.current.update.mutateAsync(status(open, next)));
      await waitFor(() => {
        expect(result.current.lead.data?.status).toBe(next);
      });
      // The card on the board sends the version it holds, too.
      expect(inList()).toEqual(result.current.lead.data);
    }
  });

  it('ends for a submission, and its row shows the new step', async () => {
    const { api, wrapper, hangReads } = setup();
    const { id, version } = firstOf(
      (await api.staff.listSubmissions({ status: 'new' }, FIRST_PAGE)).items,
    );
    const { result } = renderHook(
      () => ({ list: useStaffSubmissions({}), update: useUpdateSubmission(id) }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
    });
    hangReads();
    await act(() =>
      result.current.update.mutateAsync({
        version,
        status: 'contacted',
        listingId: null,
        assignedTo: null,
      }),
    );
    const row = () => result.current.list.data?.pages[0]?.items.find((item) => item.id === id);
    await waitFor(() => {
      expect(row()).toMatchObject({ status: 'contacted', version: version + 1 });
    });
  });

  it('ends for home sections: a change, a new one and a new order', async () => {
    const { wrapper, hangReads } = setup();
    const { result } = renderHook(
      () => ({
        list: useHomeSections(),
        save: useSaveHomeSection(),
        reorder: useReorderHomeSections(),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
    });
    hangReads();
    for (const isActive of [false, true]) {
      const first = firstOf(result.current.list.data);
      const { id, version } = first;
      const section = { ...writeOf(first), isActive };
      await act(() => result.current.save.mutateAsync({ id, request: { version, section } }));
      await waitFor(() => {
        expect(firstOf(result.current.list.data).isActive).toBe(isActive);
      });
    }
    const before = result.current.list.data?.length ?? 0;
    const section = writeOf(firstOf(result.current.list.data));
    const added = await act(() =>
      result.current.save.mutateAsync({ id: null, request: { section } }),
    );
    await waitFor(() => {
      expect(result.current.list.data).toHaveLength(before + 1);
    });
    const ids = (result.current.list.data ?? []).map(({ id }) => id).toReversed();
    expect(ids[0]).toBe(added.id);
    const answer = await act(() => result.current.reorder.mutateAsync({ ids }));
    await waitFor(() => {
      expect(result.current.list.data).toEqual(answer);
    });
  });

  it('ends for a member and the settings, each at its new version', async () => {
    const { api, wrapper, hangReads } = setup();
    const member = firstOf((await api.staff.listTeam()).filter(({ role }) => role === 'agent'));
    const { result } = renderHook(
      () => ({
        team: useTeam(),
        member: useUpdateStaff(member.id),
        settings: useSettings(),
        saveSettings: useUpdateSettings(),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.team.isSuccess && result.current.settings.isSuccess).toBe(true);
    });
    hangReads();
    for (const isActive of [false, true]) {
      const shown = () => result.current.team.data?.find(({ id }) => id === member.id);
      const now = shown();
      if (!now) throw new Error('The member is listed.');
      await act(() =>
        result.current.member.mutateAsync({ version: now.version, role: now.role, isActive }),
      );
      await waitFor(() => {
        expect(shown()?.isActive).toBe(isActive);
      });
    }
    const { data } = result.current.settings;
    if (!data) throw new Error('The settings are read.');
    const changedBy = ['usdToIqdUpdatedAt', 'usdToIqdUpdatedBy', 'updatedAt', 'updatedBy'] as const;
    const write = without(data, ...changedBy);
    await act(() =>
      result.current.saveSettings.mutateAsync({ ...write, usdToIqd: write.usdToIqd + 1 }),
    );
    await waitFor(() => {
      expect(result.current.settings.data?.version).toBe(data.version + 1);
    });
  });

  it('ends for an area, which its lists show at once', async () => {
    const { wrapper, hangReads } = setup();
    const { result } = renderHook(() => ({ areas: useStaffAreas(), create: useCreateArea() }), {
      wrapper,
    });
    await waitFor(() => {
      expect(result.current.areas.isSuccess).toBe(true);
    });
    const areas = result.current.areas.data ?? [];
    const neighborhood = firstOf(areas.filter(({ kind }) => kind === 'neighborhood'));
    const like = without(neighborhood, 'id', 'version', 'updatedAt', 'archivedAt');
    hangReads();
    const area = { ...like, name: { ckb: 'نوێ', ar: 'جديد', en: 'New one' }, aliases: [] };
    const added = await act(() => result.current.create.mutateAsync({ area }));
    await waitFor(() => {
      expect(result.current.areas.data).toContainEqual(added);
    });
  });

  it('ends for a house and its tour', async () => {
    const { wrapper, hangReads } = setup();
    const id = sampleListingId(1);
    const { result } = renderHook(
      () => ({
        house: useStaffListing(id),
        tour: useStaffTour(id),
        change: useChangeListingStatus(id),
        changeTour: useChangeTourStatus(id),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.house.isSuccess && result.current.tour.isSuccess).toBe(true);
    });
    const { house, tour } = result.current;
    if (!house.data || !tour.data) throw new Error('The house has a tour.');
    const { version } = house.data;
    const tourVersion = tour.data.version;
    hangReads();
    await act(() => result.current.change.mutateAsync({ version, status: 'reserved' }));
    await act(() =>
      result.current.changeTour.mutateAsync({ version: tourVersion, status: 'draft' }),
    );
    await waitFor(() => {
      expect(result.current.house.data?.status).toBe('reserved');
      expect(result.current.tour.data?.status).toBe('draft');
    });
  });
});

it('puts no lead back that was forgotten while its save ran', async () => {
  const { api, client, wrapper } = setup();
  const lead = firstOf((await api.staff.listLeads({}, FIRST_PAGE)).items);
  const { result, unmount } = renderHook(
    () => ({
      lead: useStaffLead(lead.id),
      list: useStaffLeads({}),
      update: useUpdateLead(lead.id),
      forget: useForgetAnswers(),
    }),
    { wrapper },
  );
  await waitFor(() => {
    expect(result.current.lead.isSuccess && result.current.list.isSuccess).toBe(true);
  });
  api.controls.setLatency(30);
  const save = result.current.update.mutateAsync(status(lead, 'won'));
  unmount();
  result.current.forget();
  await save;
  expect(client.getQueriesData({ queryKey: queryKeys.staff.leads() })).toEqual([]);
  expect(client.getQueryData(queryKeys.staff.lead(lead.id))).toBeUndefined();
});

describe('offline', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('refuses a change of a house or tour at once, instead of holding it back', async () => {
    const { api, wrapper } = setup();
    const id = sampleListingId(1);
    const { result } = renderHook(
      () => ({ house: useChangeListingStatus(id), tour: useChangeTourStatus(id) }),
      { wrapper },
    );
    api.controls.setFailure('NETWORK');
    onlineManager.setOnline(false);
    act(() => {
      result.current.house.mutate({ version: 1, status: 'reserved' });
      result.current.tour.mutate({ version: 1, status: 'draft' });
    });
    await waitFor(() => {
      expect(result.current.house.error).toMatchObject({ code: 'NETWORK' });
      expect(result.current.tour.error).toMatchObject({ code: 'NETWORK' });
    });
  });
});
