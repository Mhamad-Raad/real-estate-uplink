import type {
  ActivityQuery,
  ListingFiltersInput,
  Locale,
  StaffAreaQuery,
  StaffLeadQuery,
  StaffListingQuery,
  StaffSubmissionQuery,
} from '@uplink/contracts';

const ROOT = 'uplink';

/**
 * Every query key in one place, from the broadest to the most precise, so a write can refresh
 * exactly what it changed (`invalidateQueries({ queryKey: queryKeys.staff.leads() })`).
 */
export const queryKeys = {
  all: [ROOT] as const,
  public: {
    all: () => [ROOT, 'public'] as const,
    appConfig: () => [ROOT, 'public', 'app-config'] as const,
    home: (cityId: string) => [ROOT, 'public', 'home', cityId] as const,
    search: (filters: ListingFiltersInput, limit: number) =>
      [ROOT, 'public', 'search', filters, limit] as const,
    mapPins: (filters: ListingFiltersInput) => [ROOT, 'public', 'map-pins', filters] as const,
    listing: (code: string) => [ROOT, 'public', 'listing', code] as const,
    tour: (code: string, locale: Locale) => [ROOT, 'public', 'tour', code, locale] as const,
    similar: (code: string) => [ROOT, 'public', 'similar', code] as const,
    areas: (cityId: string) => [ROOT, 'public', 'areas', cityId] as const,
  },
  staff: {
    all: () => [ROOT, 'staff'] as const,
    overview: () => [ROOT, 'staff', 'overview'] as const,
    listings: (query?: StaffListingQuery) =>
      query
        ? ([ROOT, 'staff', 'listings', query] as const)
        : ([ROOT, 'staff', 'listings'] as const),
    listing: (id: string) => [ROOT, 'staff', 'listing', id] as const,
    listingPrices: (id: string) => [ROOT, 'staff', 'listing', id, 'prices'] as const,
    listingHistory: (id: string) => [ROOT, 'staff', 'listing', id, 'history'] as const,
    /** Beside the house, not under it: reading the house again does not read its files again. */
    listingMedia: (id: string) => [ROOT, 'staff', 'listing-media', id] as const,
    /** With who has the house, so its own photographer is named again after every change. */
    housePhotographers: (id: string, photographerId?: string | null) =>
      photographerId === undefined
        ? ([ROOT, 'staff', 'listing', id, 'photographers'] as const)
        : ([ROOT, 'staff', 'listing', id, 'photographers', photographerId] as const),
    tour: (listingId: string) => [ROOT, 'staff', 'tour', listingId] as const,
    tourImport: (listingId: string) => [ROOT, 'staff', 'tour-import', listingId] as const,
    submissions: (query?: StaffSubmissionQuery) =>
      query
        ? ([ROOT, 'staff', 'submissions', query] as const)
        : ([ROOT, 'staff', 'submissions'] as const),
    submission: (id: string) => [ROOT, 'staff', 'submission', id] as const,
    leads: (query?: StaffLeadQuery) =>
      query ? ([ROOT, 'staff', 'leads', query] as const) : ([ROOT, 'staff', 'leads'] as const),
    lead: (id: string) => [ROOT, 'staff', 'lead', id] as const,
    homeSections: () => [ROOT, 'staff', 'home-sections'] as const,
    areas: (query?: StaffAreaQuery) =>
      query ? ([ROOT, 'staff', 'areas', query] as const) : ([ROOT, 'staff', 'areas'] as const),
    team: () => [ROOT, 'staff', 'team'] as const,
    settings: () => [ROOT, 'staff', 'settings'] as const,
    activity: (query?: ActivityQuery) =>
      query
        ? ([ROOT, 'staff', 'activity', query] as const)
        : ([ROOT, 'staff', 'activity'] as const),
  },
};
