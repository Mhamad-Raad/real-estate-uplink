import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  type ActivityEntry,
  type ActivityQuery,
  type AssignPhotographerRequest,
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

/** The first page has no cursor. */
const firstPage = (): string | null => null;

/** What a staff list asks for first. A server render loads the same page to hand to the hook. */
export const FIRST_PAGE = { limit: PAGE_LIMIT.max } as const;

/** A staff table, a page at a time. `initialPage` is a first page the server already loaded. */
const usePagedQuery = <Item>(
  queryKey: readonly unknown[],
  load: (page: { cursor?: string; limit: number }, options: CallOptions) => Promise<Page<Item>>,
  initialPage?: Page<Item>,
) =>
  useInfiniteQuery({
    queryKey,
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

export const useStaffListings = (query: StaffListingQuery) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.listings(query), (page, options) =>
    api.staff.listListings(query, page, options),
  );
};

export const useStaffListing = (id: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.listing(id),
    queryFn: ({ signal }) => api.staff.getListing(id, { signal }),
  });
};

/** After a listing changes: its page is updated, lists, counts and the history are refreshed. */
const useListingSaved = () => {
  const client = useQueryClient();
  return async (listing: StaffListing) => {
    client.setQueryData(queryKeys.staff.listing(listing.id), listing);
    await Promise.all(
      [
        queryKeys.staff.listings(),
        queryKeys.staff.listingPrices(listing.id),
        queryKeys.staff.overview(),
        queryKeys.staff.activity(),
        queryKeys.public.all(),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
  };
};

/** The key is made once per form send (`createIdempotencyKey`), so a retry adds the house once. */
export const useCreateListing = () => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: ({ listing, idempotencyKey }: { listing: ListingWrite; idempotencyKey: string }) =>
      api.staff.createListing(listing, { idempotencyKey }),
    onSuccess,
  });
};

export const useSetListingPrices = (id: string) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: (request: SetListingPricesRequest) => api.staff.setListingPrices(id, request),
    onSuccess,
  });
};

export const useFeatureListing = (id: string) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: (request: FeatureListingRequest) => api.staff.featureListing(id, request),
    onSuccess,
  });
};

export const useUnfeatureListing = (id: string) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: (request: UnfeatureListingRequest) => api.staff.unfeatureListing(id, request),
    onSuccess,
  });
};

/** Who `house` can go to, and who has it. The names on screen stay while new ones load. */
export const useHousePhotographers = ({
  id,
  photographerId,
}: Pick<StaffListing, 'id' | 'photographerId'>) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.housePhotographers(id, photographerId),
    queryFn: ({ signal }) => api.staff.listHousePhotographers(id, { signal }),
    placeholderData: keepPreviousData,
  });
};

/**
 * After a failure the house and the names are read again: only the answer may have been lost, or
 * someone was switched off. The save never waits for these reads, and offline it fails at once
 * instead of waiting for the connection.
 */
export const useAssignPhotographer = (id: string) => {
  const api = useUplinkApi();
  const client = useQueryClient();
  const onSaved = useListingSaved();
  return useMutation({
    networkMode: 'always',
    mutationFn: (request: AssignPhotographerRequest) => api.staff.assignPhotographer(id, request),
    onSuccess: (listing) => {
      void onSaved(listing);
    },
    onError: () => {
      // The key of the names starts with the house's, so this reads both.
      void client.invalidateQueries({ queryKey: queryKeys.staff.listing(id) });
    },
  });
};

/** A house's price history, newest change first. */
export const useListingPrices = (id: string) => {
  const api = useUplinkApi();
  return usePagedQuery(queryKeys.staff.listingPrices(id), (page, options) =>
    api.staff.listListingPrices(id, page, options),
  );
};

/** A save that hits VERSION_CONFLICT means someone else saved first: reload and try again. */
export const useSaveListing = (id: string) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: (request: SaveListingRequest) => api.staff.saveListing(id, request),
    onSuccess,
  });
};

export const useChangeListingStatus = (id: string) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: (request: ChangeListingStatusRequest) => api.staff.changeListingStatus(id, request),
    onSuccess,
  });
};

/** `house` with its photos in the order the API answered, at the version after it. */
const inOrder = (house: StaffListing, { version, photos }: PhotoOrder): StaffListing => {
  const byId = new Map(house.photos.map((photo) => [photo.id, photo]));
  return { ...house, version, photos: photos.flatMap(({ id }) => byId.get(id) ?? []) };
};

/** Saves the photo order of `house`, which must hold the photos the request names. */
export const useReorderListingPhotos = (house: StaffListing) => {
  const api = useUplinkApi();
  const onSuccess = useListingSaved();
  return useMutation({
    mutationFn: async (request: ReorderListingPhotosRequest) =>
      inOrder(house, await api.staff.reorderListingPhotos(house.id, request)),
    onSuccess,
  });
};

export const useStaffTour = (listingId: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.tour(listingId),
    queryFn: ({ signal }) => api.staff.getTour(listingId, { signal }),
  });
};

/** After a tour changes: it is cached, and its house, the history and public pages are refreshed. */
const useTourSaved = (listingId: string) => {
  const client = useQueryClient();
  return async (tour: StaffTour) => {
    client.setQueryData(queryKeys.staff.tour(listingId), tour);
    await Promise.all(
      [
        queryKeys.staff.listing(listingId),
        queryKeys.staff.listings(),
        queryKeys.staff.activity(),
        queryKeys.public.all(),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
  };
};

export const useSaveTour = (listingId: string) => {
  const api = useUplinkApi();
  const onSuccess = useTourSaved(listingId);
  return useMutation({
    mutationFn: (request: SaveTourRequest) => api.staff.saveTour(listingId, request),
    onSuccess,
  });
};

export const useChangeTourStatus = (listingId: string) => {
  const api = useUplinkApi();
  const onSuccess = useTourSaved(listingId);
  return useMutation({
    mutationFn: (request: ChangeTourStatusRequest) =>
      api.staff.changeTourStatus(listingId, request),
    onSuccess,
  });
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
    initialPage,
  );
};
