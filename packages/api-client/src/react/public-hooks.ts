import { skipToken, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import {
  type CreateLeadRequest,
  type CreateSubmissionRequest,
  type ListingFiltersInput,
  type Locale,
  PAGE_LIMIT,
} from '@uplink/contracts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';

/** Contact numbers, cities, the exchange rate and the lowest app version still allowed. */
export const useAppConfig = () => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.appConfig(),
    queryFn: ({ signal }) => api.public.getAppConfig({ signal }),
  });
};

/** The home sections for a city; waits while the city is not known yet. */
export const useHome = (cityId: string | undefined) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.home(cityId ?? ''),
    queryFn:
      cityId === undefined ? skipToken : ({ signal }) => api.public.getHome(cityId, { signal }),
  });
};

/** The first page has no cursor. */
const firstPage = (): string | null => null;

/** Search results, a page at a time; `fetchNextPage` loads more while `hasNextPage`. */
export const useSearchListings = (
  filters: ListingFiltersInput,
  limit: number = PAGE_LIMIT.default,
) => {
  const api = useUplinkApi();
  return useInfiniteQuery({
    queryKey: queryKeys.public.search(filters, limit),
    queryFn: ({ pageParam, signal }) =>
      api.public.searchListings(
        filters,
        pageParam === null ? { limit } : { cursor: pageParam, limit },
        { signal },
      ),
    initialPageParam: firstPage(),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
};

export const useMapPins = (filters: ListingFiltersInput) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.mapPins(filters),
    queryFn: ({ signal }) => api.public.listMapPins(filters, { signal }),
  });
};

export const useListing = (code: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.listing(code),
    queryFn: ({ signal }) => api.public.getListing(code, { signal }),
  });
};

/** The tour with room names in the given language. */
export const useTour = (code: string, locale: Locale) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.tour(code, locale),
    queryFn: ({ signal }) => api.public.getTour(code, locale, { signal }),
  });
};

export const useSimilarListings = (code: string) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.similar(code),
    queryFn: ({ signal }) => api.public.listSimilar(code, { signal }),
  });
};

/** The city and its neighbourhoods, for the area picker. */
export const useAreas = (cityId: string | undefined) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.public.areas(cityId ?? ''),
    queryFn:
      cityId === undefined ? skipToken : ({ signal }) => api.public.listAreas(cityId, { signal }),
  });
};

type Write<Request> = { readonly request: Request; readonly idempotencyKey: string };

/** Make the key once per send and reuse it when the customer taps "try again". */
export const useCreateLead = () => {
  const api = useUplinkApi();
  return useMutation({
    mutationFn: ({ request, idempotencyKey }: Write<CreateLeadRequest>) =>
      api.public.createLead(request, { idempotencyKey }),
  });
};

export const useCreateSubmission = () => {
  const api = useUplinkApi();
  return useMutation({
    mutationFn: ({ request, idempotencyKey }: Write<CreateSubmissionRequest>) =>
      api.public.createSubmission(request, { idempotencyKey }),
  });
};
