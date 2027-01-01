import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ActivityEntry,
  type ActivityQuery,
  type ChangeListingStatusRequest,
  type FeatureListingRequest,
  type ListingWrite,
  PAGE_LIMIT,
  type Overview,
  type Page,
  type PhotoOrder,
  type ReorderListingPhotosRequest,
  type SaveListingRequest,
  type SaveTourRequest,
  type SetListingPricesRequest,
  type ChangeTourStatusRequest,
  type StaffTour,
  type StaffLeadQuery,
  type StaffListing,
  type StaffListingQuery,
  type StaffSubmissionQuery,
  type UnfeatureListingRequest,
} from '@uplink/contracts';
import type { CallOptions } from '../port.ts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';
import { keepAnswer, useRefreshAround } from './record-cache.ts';

/** The first page has no cursor. */
const firstPage = (): string | null => null;

/** What a staff list asks for first. A server render loads the same page to hand to the hook. */
export const FIRST_PAGE = { limit: PAGE_LIMIT.max } as const;

/** A staff table, a page at a time. `initialPage` is a first page the server already loaded. */
const usePagedQuery = <Item>(
  queryKey: readonly unknown[],
  load: (page: { cursor?: string; limit: number }, options: CallOptions) => Promise<Page<Item>>,
  { initialPage, enabled = true }: { initialPage?: Page<Item> | undefined; enabled?: boolean } = {},
) =>
  useInfiniteQuery({
    queryKey,
    enabled,
    queryFn: ({ pageParam, signal }) =>
      load(pageParam === null ? FIRST_PAGE : { cursor: pageParam, limit: PAGE_LIMIT.max }, {
        signal,
      }),
    initialPageParam: firstPage(),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    ...(initialPage === undefined
      ? {}
      : { initialData: { pages: [initialPage], pageParams: [firstPage()] } }),
  });

/** `initial` is the overview the server already loaded, so the first paint has the numbers. */
export const useOverview = (initial?: Overview) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.overview(),
    queryFn: ({ signal }) => api.staff.getOverview({ signal }),
    ...(initial === undefined ? {} : { initialData: initial }),
  });
};

/** Not `enabled`, it asks for nothing: for a search that is not complete yet. */
export const useStaffListings = (
  query: StaffListingQuery,
  { enabled = true }: { readonly enabled?: boolean } = {},
) => {
  const api = useUplinkApi();
  return usePagedQuery(
    queryKeys.staff.listings(query),
    (page, options) => api.staff.listListings(query, page, options),
    { enabled },
  );
};

export const useStaffListing = (id: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.listing(id),
    queryFn: ({ signal }) => api.staff.getListing(id, { signal }),
  });
};

/**
 * A write to a house: its page shows the answer, and everything around it is refreshed without
 * waiting for that. Offline it fails at once, so the form can say so and keep what was typed.
 */
const useListingWrite = <Variables>(write: (variables: Variables) => Promise<StaffListing>) => {
  const client = useQueryClient();
  const refresh = useRefreshAround();
  return useMutation({
    networkMode: 'always',
    mutationFn: write,
    onSuccess: async (listing) => {
      await keepAnswer(client, queryKeys.staff.listing(listing.id), listing);
      void refresh(listing.id);
    },
  });
};

/** The key is made once per form send (`createIdempotencyKey`), so a retry adds the house once. */
export const useCreateListing = () => {
  const api = useUplinkApi();
  return useListingWrite(
    ({ listing, idempotencyKey }: { listing: ListingWrite; idempotencyKey: string }) =>
      api.staff.createListing(listing, { idempotencyKey }),
  );
};

export const useSetListingPrices = (id: string) => {
  const api = useUplinkApi();
  return useListingWrite((request: SetListingPricesRequest) =>
    api.staff.setListingPrices(id, request),
  );
};

export const useFeatureListing = (id: string) => {
  const api = useUplinkApi();
  return useListingWrite((request: FeatureListingRequest) => api.staff.featureListing(id, request));
};

export const useUnfeatureListing = (id: string) => {
  const api = useUplinkApi();
  return useListingWrite((request: UnfeatureListingRequest) =>
    api.staff.unfeatureListing(id, request),
  );
};

/** A house's price history, newest change first. */
export const useListingPrices = (id: string) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.listingPrices(id), (page, options) =>
    api.staff.listListingPrices(id, page, options),
  );
};

/** Who changed a house, when and what, newest change first. */
export const useListingHistory = (id: string) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.listingHistory(id), (page, options) =>
    api.staff.listListingHistory(id, page, options),
  );
};

/** A save that hits VERSION_CONFLICT means someone else saved first: reload and try again. */
export const useSaveListing = (id: string) => {
  const api = useUplinkApi();
  return useListingWrite((request: SaveListingRequest) => api.staff.saveListing(id, request));
};

export const useChangeListingStatus = (id: string) => {
  const api = useUplinkApi();
  return useListingWrite((request: ChangeListingStatusRequest) =>
    api.staff.changeListingStatus(id, request),
  );
};

/** `house` with its photos in the order the API answered, at the version after it. */
const inOrder = (house: StaffListing, { version, photos }: PhotoOrder): StaffListing => {
  const byId = new Map(house.photos.map((photo) => [photo.id, photo]));
  return { ...house, version, photos: photos.flatMap(({ id }) => byId.get(id) ?? []) };
};

/** Saves the photo order of `house`, which must hold the photos the request names. */
export const useReorderListingPhotos = (house: StaffListing) => {
  const api = useUplinkApi();
  return useListingWrite(async (request: ReorderListingPhotosRequest) =>
    inOrder(house, await api.staff.reorderListingPhotos(house.id, request)),
  );
};

export const useStaffTour = (listingId: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.tour(listingId),
    queryFn: ({ signal }) => api.staff.getTour(listingId, { signal }),
  });
};

/** A write to a tour, as `useListingWrite`; its house, the history and public pages are refreshed. */
const useTourWrite = <Variables>(
  listingId: string,
  write: (variables: Variables) => Promise<StaffTour>,
) => {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: write,
    onSuccess: async (tour) => {
      await keepAnswer(client, queryKeys.staff.tour(listingId), tour);
      for (const queryKey of [
        queryKeys.staff.listing(listingId),
        queryKeys.staff.listings(),
        queryKeys.staff.activity(),
        queryKeys.public.all(),
      ]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
};

export const useSaveTour = (listingId: string) => {
  const api = useUplinkApi();
  return useTourWrite(listingId, (request: SaveTourRequest) =>
    api.staff.saveTour(listingId, request),
  );
};

export const useChangeTourStatus = (listingId: string) => {
  const api = useUplinkApi();
  return useTourWrite(listingId, (request: ChangeTourStatusRequest) =>
    api.staff.changeTourStatus(listingId, request),
  );
};

export const useStaffSubmissions = (query: StaffSubmissionQuery) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.submissions(query), (page, options) =>
    api.staff.listSubmissions(query, page, options),
  );
};

export const useStaffSubmission = (id: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.submission(id),
    queryFn: ({ signal }) => api.staff.getSubmission(id, { signal }),
  });
};

export const useStaffLeads = (query: StaffLeadQuery) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.leads(query), (page, options) =>
    api.staff.listLeads(query, page, options),
  );
};

export const useStaffLead = (id: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.lead(id),
    queryFn: ({ signal }) => api.staff.getLead(id, { signal }),
  });
};

export const useActivity = (query: ActivityQuery, initialPage?: Page<ActivityEntry>) => {
  const api = useUplinkApi();
  return usePagedQuery(
    queryKeys.staff.activity(query),
    (page, options) => api.staff.listActivity(query, page, options),
    { initialPage },
  );
};
