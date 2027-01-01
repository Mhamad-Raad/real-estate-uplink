import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { sampleAreaId, sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  createIdempotencyKey,
  createQueryClient,
  FIRST_PAGE,
  isRetryable,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
  useActivity,
  useAppConfig,
  useAssignPhotographer,
  useChangeTourStatus,
  useCreateLead,
  useDropTakenListing,
  useForgetAnswers,
  useHome,
  useListing,
  useOverview,
  useSaveListing,
  useSearchListings,
  useStaffLeads,
  useStaffListing,
  useStaffTour,
  useStaffSubmissions,
  useUpdateLead,
  useUpdateSubmission,
  useUplinkApi,
} from '../src/index.ts';
import { createSampleApi, type SampleApi } from '../src/sample/index.ts';

const slemani = sampleAreaId('slemani');

const setup = (api: SampleApi = createSampleApi({ now: () => SAMPLE_EPOCH })) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={client}>
      {children}
    </UplinkApiProvider>
  );
  return { api, client, wrapper };
};

describe('hooks', () => {
  it('loads the home sections', async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useHome(slemani), { wrapper });
    expect(result.current.isPending).toBe(true);
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data?.sections.length).toBeGreaterThan(0);
  });

  it('waits while the city is not known', () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useHome(undefined), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('shows the error code when the API fails', async () => {
    const api = createSampleApi({ failure: 'NETWORK', now: () => SAMPLE_EPOCH });
    const { wrapper } = setup(api);
    const { result } = renderHook(() => useListing('UPL-0001'), { wrapper });
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.error).toBeInstanceOf(UplinkApiError);
    expect(result.current.error).toMatchObject({ code: 'NETWORK' });
  });

  it('loads search results page by page', async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useSearchListings({ cityId: slemani }, 4), { wrapper });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    // Reading `data` here also makes the hook re-render when it changes (tracked properties).
    expect(result.current.data?.pages).toHaveLength(1);
    expect(result.current.hasNextPage).toBe(true);
    await act(() => result.current.fetchNextPage());
    await waitFor(() => {
      expect(result.current.data?.pages).toHaveLength(2);
    });
    const codes = result.current.data?.pages.flatMap(({ items }) => items.map(({ code }) => code));
    expect(new Set(codes).size).toBe(8);
  });

  it('sends a call-back request', async () => {
    const { wrapper, api } = setup();
    const { result } = renderHook(() => useCreateLead(), { wrapper });
    const request = {
      channel: 'callback',
      listingCode: 'UPL-0002',
      locale: 'ar',
      name: 'Sample',
      phone: '+9647500000997',
      preferredTime: 'any',
    } as const;
    await act(() =>
      result.current.mutateAsync({ request, idempotencyKey: createIdempotencyKey() }),
    );
    const leads = await api.staff.listLeads({ listingId: sampleListingId(2) }, {});
    expect(leads.items[0]).toMatchObject({ name: 'Sample', locale: 'ar' });
  });

  it('puts a saved listing in the cache and refreshes the counts', async () => {
    const { wrapper, client, api } = setup();
    const listing = await api.staff.getListing(sampleListingId(1));
    const { result } = renderHook(
      () => ({
        save: useSaveListing(listing.id),
        page: useStaffListing(listing.id),
        overview: useOverview(),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.overview.isSuccess).toBe(true);
    });
    const { owner, title, price, facts, features, areaId, location } = listing;
    const { locationPrecision, description, featured, propertyType } = listing;
    if (owner === undefined) throw new Error('The sample acts as the owner, who sees it.');
    const write = { owner, price, facts, features, areaId, location, locationPrecision };
    await act(() =>
      result.current.save.mutateAsync({
        version: listing.version,
        listing: {
          ...write,
          description,
          featured,
          propertyType,
          title: { ...title, en: 'Saved' },
        },
      }),
    );
    expect(client.getQueryData(queryKeys.staff.listing(listing.id))).toMatchObject({ version: 2 });
    await waitFor(() => {
      expect(client.getQueryState(queryKeys.staff.overview())?.dataUpdateCount).toBe(2);
    });
  });

  it('keeps a saved house and tour when a read from before the save arrives late', async () => {
    const { api, client, wrapper } = setup();
    const id = sampleListingId(1);
    const useAll = () => ({
      house: useStaffListing(id),
      tour: useStaffTour(id),
      assign: useAssignPhotographer(id),
      changeTour: useChangeTourStatus(id),
    });
    const { result } = renderHook(useAll, { wrapper });
    await waitFor(() => {
      expect(result.current.house.isSuccess && result.current.tour.isSuccess).toBe(true);
    });
    const house = await api.staff.getListing(id);
    const tour = await api.staff.getTour(id);
    const [photographer] = await api.staff.listHousePhotographers(id);
    if (tour === null || photographer === undefined) throw new Error('No tour or photographer');
    /** Starts a slow read, saves, and only then lets the read answer. */
    const saveDuringRead = async (
      queryKey: readonly unknown[],
      hold: (until: Promise<undefined>) => void,
      save: () => Promise<unknown>,
    ) => {
      const held = Promise.withResolvers<undefined>();
      hold(held.promise);
      void client.refetchQueries({ queryKey, exact: true });
      await act(save);
      await act(async () => {
        held.resolve(undefined);
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    };

    await saveDuringRead(
      queryKeys.staff.listing(id),
      (until) => {
        vi.spyOn(api.staff, 'getListing').mockImplementationOnce(() => until.then(() => house));
      },
      () =>
        result.current.assign.mutateAsync({
          version: house.version,
          photographerId: photographer.id,
        }),
    );
    expect(result.current.house.data?.photographerId).toBe(photographer.id);

    await saveDuringRead(
      queryKeys.staff.tour(id),
      (until) => {
        vi.spyOn(api.staff, 'getTour').mockImplementationOnce(() => until.then(() => tour));
      },
      () => result.current.changeTour.mutateAsync({ version: tour.version, status: 'draft' }),
    );
    expect(result.current.tour.data?.status).toBe('draft');
  });

  it('does not put a house or tour back that was forgotten while its save ran', async () => {
    const { api, client, wrapper } = setup();
    const id = sampleListingId(1);
    const useWrites = () => ({
      house: useStaffListing(id),
      tour: useStaffTour(id),
      assign: useAssignPhotographer(id),
      changeTour: useChangeTourStatus(id),
      forget: useForgetAnswers(),
    });
    const { result, unmount } = renderHook(useWrites, { wrapper });
    await waitFor(() => {
      expect(result.current.house.isSuccess && result.current.tour.isSuccess).toBe(true);
    });
    const { house, tour, assign, changeTour, forget } = result.current;
    if (!house.data || !tour.data) throw new Error('The sample house has a tour.');
    api.controls.setLatency(30);
    const saves = [
      assign.mutateAsync({ version: house.data.version, photographerId: null }),
      changeTour.mutateAsync({ version: tour.data.version, status: 'draft' }),
    ];
    // The page goes, and a sign-in page empties the cache.
    unmount();
    forget();
    await Promise.all(saves);
    expect(client.getQueryData(queryKeys.staff.listing(id))).toBeUndefined();
    expect(client.getQueryData(queryKeys.staff.tour(id))).toBeUndefined();
  });

  it('leaves the next member’s own first read of the house alone', async () => {
    const { api, client, wrapper } = setup();
    const id = sampleListingId(1);
    const { version } = await api.staff.getListing(id);
    api.controls.setLatency(30);
    const { result } = renderHook(
      () => ({ house: useStaffListing(id), assign: useAssignPhotographer(id) }),
      { wrapper },
    );
    const read = Promise.withResolvers<undefined>();
    const getListing = api.staff.getListing.bind(api.staff);
    client.clear();
    vi.spyOn(api.staff, 'getListing').mockImplementation(async (...args) => {
      await read.promise;
      return getListing(...args);
    });
    const next = renderHook(() => useStaffListing(id), { wrapper });
    await act(() => result.current.assign.mutateAsync({ version, photographerId: null }));
    read.resolve(undefined);
    await waitFor(() => {
      expect(next.result.current.isSuccess).toBe(true);
    });
  });

  it('keeps a house gone that was taken while its save ran', async () => {
    const { api, client, wrapper } = setup();
    const id = sampleListingId(1);
    const { result, rerender } = renderHook(
      ({ isTaken }: { readonly isTaken: boolean }) => {
        useDropTakenListing(id, isTaken);
        return { house: useStaffListing(id), assign: useAssignPhotographer(id) };
      },
      { wrapper, initialProps: { isTaken: false } },
    );
    await waitFor(() => {
      expect(result.current.house.isSuccess).toBe(true);
    });
    const version = result.current.house.data?.version ?? 0;
    api.controls.setLatency(30);
    const save = result.current.assign.mutateAsync({ version, photographerId: null });
    rerender({ isTaken: true });
    await act(() => save);
    expect(client.getQueryData(queryKeys.staff.listing(id))).toBeUndefined();
  });

  it('refuses a staff write at once while offline, instead of holding it back', async () => {
    const { api, wrapper } = setup();
    const lead = (await api.staff.listLeads({}, FIRST_PAGE)).items[0];
    if (lead === undefined) throw new Error('The samples have leads.');
    const { result } = renderHook(() => useUpdateLead(lead.id), { wrapper });
    api.controls.setFailure('NETWORK');
    onlineManager.setOnline(false);
    try {
      act(() => {
        const { version } = lead;
        result.current.mutate({ version, status: 'won', assignedTo: null, notes: null });
      });
      await waitFor(() => {
        expect(result.current.error).toMatchObject({ code: 'NETWORK' });
      });
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('reads the leads again after a conflict, so a second try works', async () => {
    const { wrapper, api } = setup();
    const lead = (await api.staff.listLeads({}, FIRST_PAGE)).items[0];
    if (lead === undefined) throw new Error('The samples have leads.');
    const { result } = renderHook(
      () => ({ list: useStaffLeads({}), update: useUpdateLead(lead.id) }),
      { wrapper },
    );
    const shown = () =>
      result.current.list.data?.pages[0]?.items.find(({ id }) => id === lead.id)?.version;
    await waitFor(() => {
      expect(shown()).toBe(lead.version);
    });
    const change = { status: 'won', assignedTo: null, notes: null } as const;
    await api.staff.updateLead(lead.id, { ...change, version: lead.version, notes: 'Theirs' });
    const send = (version: number) => result.current.update.mutateAsync({ ...change, version });
    await act(() => expect(send(lead.version)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' }));
    await waitFor(() => {
      expect(shown()).toBe(lead.version + 1);
    });
    await act(() => expect(send(lead.version + 1)).resolves.toMatchObject({ status: 'won' }));
  });

  it('reads the submissions again after a conflict', async () => {
    const { wrapper, api } = setup();
    const submission = (await api.staff.listSubmissions({ status: 'new' }, FIRST_PAGE)).items[0];
    if (submission === undefined) throw new Error('The samples have a new submission.');
    const { id, version } = submission;
    const { result } = renderHook(
      () => ({ list: useStaffSubmissions({}), update: useUpdateSubmission(id) }),
      { wrapper },
    );
    const shown = () => result.current.list.data?.pages[0]?.items.find((item) => item.id === id);
    await waitFor(() => {
      expect(shown()?.status).toBe('new');
    });
    const change = { version, status: 'contacted', listingId: null, assignedTo: null } as const;
    await api.staff.updateSubmission(id, change);
    await act(() =>
      expect(result.current.update.mutateAsync(change)).rejects.toMatchObject({
        code: 'VERSION_CONFLICT',
      }),
    );
    await waitFor(() => {
      expect(shown()?.status).toBe('contacted');
    });
  });

  it('starts from data the server already loaded, without loading again', async () => {
    const server = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [overview, activity] = await Promise.all([
      server.staff.getOverview(),
      server.staff.listActivity({}, FIRST_PAGE),
    ]);
    // The app's client: data younger than its stale time is not loaded again. The browser's API
    // fails, so any request would show.
    const client = createQueryClient();
    const browser = createSampleApi({ failure: 'NETWORK', now: () => SAMPLE_EPOCH });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <UplinkApiProvider api={browser} queryClient={client}>
        {children}
      </UplinkApiProvider>
    );
    const { result } = renderHook(
      () => ({ overview: useOverview(overview), activity: useActivity({}, activity) }),
      { wrapper },
    );
    expect(result.current.overview.data).toEqual(overview);
    expect(result.current.activity.data?.pages).toEqual([activity]);
    expect(result.current.overview.isFetching).toBe(false);
    expect(result.current.activity.isFetching).toBe(false);
    expect(result.current.overview.isError || result.current.activity.isError).toBe(false);
  });

  it('shows an app config the phone kept at once, and refreshes it behind', async () => {
    const { api, client, wrapper } = setup();
    const fresh = await api.public.getAppConfig();
    const kept = { ...fresh, featureFlags: { kept: true } };
    client.setDefaultOptions({ queries: { retry: false, staleTime: 60_000 } });
    client.setQueryData(queryKeys.public.appConfig(), kept, { updatedAt: 0 });
    const { result } = renderHook(() => useAppConfig(), { wrapper });
    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toEqual(kept);
    await waitFor(() => {
      expect(result.current.data).toEqual(fresh);
    });
  });

  it.each(['NETWORK', 'RATE_LIMITED', 'INTERNAL'] as const)(
    'keeps the app config it has when the refresh fails with %s',
    async (failure) => {
      const { api, client, wrapper } = setup();
      const kept = await api.public.getAppConfig();
      client.setQueryData(queryKeys.public.appConfig(), kept, { updatedAt: 0 });
      api.controls.setFailure(failure);
      const { result } = renderHook(() => useAppConfig(), { wrapper });
      await waitFor(() => {
        expect(result.current.isError).toBe(true);
      });
      expect(result.current.data).toEqual(kept);
    },
  );

  it('needs the provider', () => {
    expect(() => renderHook(() => useUplinkApi())).toThrow('UplinkApiProvider');
  });
});

describe('retries', () => {
  it('retries network trouble but not a refused request', () => {
    expect(isRetryable(new UplinkApiError('NETWORK', 'Offline.'))).toBe(true);
    expect(isRetryable(new UplinkApiError('INTERNAL', 'Broken.'))).toBe(true);
    expect(isRetryable(new UplinkApiError('NOT_FOUND', 'Gone.'))).toBe(false);
    expect(isRetryable(new UplinkApiError('VERSION_CONFLICT', 'Stale.'))).toBe(false);
  });

  it('makes keys the API accepts', () => {
    expect(createIdempotencyKey()).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(createIdempotencyKey()).not.toBe(createIdempotencyKey());
  });
});
