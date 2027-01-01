import type {
  ActivityEntry,
  ActivityQuery,
  AppConfig,
  ArchiveAreaRequest,
  Area,
  CreateAreaRequest,
  AssignPhotographerRequest,
  ChangeListingStatusRequest,
  FeatureListingRequest,
  HousePhotographer,
  CreateLeadRequest,
  CreateLeadResponse,
  CreateSubmissionRequest,
  CreateSubmissionResponse,
  Home,
  InviteStaffRequest,
  ListingCard,
  ListingDetail,
  ListingFiltersInput,
  ListingHistoryEntry,
  ListingWrite,
  Locale,
  MapPin,
  MediaUpload,
  MediaUploadLinks,
  Overview,
  Page,
  PageRequest,
  PhotoOrder,
  PriceChange,
  ReorderHomeSectionsRequest,
  ReorderListingPhotosRequest,
  SaveHomeSectionRequest,
  SaveListingRequest,
  SaveTourRequest,
  SetListingPricesRequest,
  StartAgreementUploadRequest,
  StartMediaUploadRequest,
  StartTourImportRequest,
  StartTourRoomUploadRequest,
  ChangeTourStatusRequest,
  StaffArea,
  StaffAreaQuery,
  StaffHomeSection,
  StaffLead,
  StaffLeadQuery,
  StaffListing,
  StaffListingQuery,
  StaffMedia,
  StaffMember,
  StaffSettings,
  StaffSubmission,
  StaffSubmissionQuery,
  StaffTour,
  Tour,
  UnfeatureListingRequest,
  UpdateAreaRequest,
  UpdateLeadRequest,
  UpdateSettingsRequest,
  UpdateStaffRequest,
  UpdateSubmissionRequest,
  TourImport,
  TourImportPlan,
} from '@uplink/contracts';

/** Lets a screen that goes away cancel what it asked for. */
export type CallOptions = { readonly signal?: AbortSignal };

/** Public writes carry a key made once per form send, so a retry is stored only once. */
export type WriteOptions = CallOptions & { readonly idempotencyKey: string };

/** What the customer app reads and writes. Answers never hold private fields. */
export type PublicApi = {
  getAppConfig(options?: CallOptions): Promise<AppConfig>;
  getHome(cityId: string, options?: CallOptions): Promise<Home>;
  searchListings(
    filters: ListingFiltersInput,
    page: PageRequest,
    options?: CallOptions,
  ): Promise<Page<ListingCard>>;
  listMapPins(filters: ListingFiltersInput, options?: CallOptions): Promise<MapPin[]>;
  getListing(code: string, options?: CallOptions): Promise<ListingDetail>;
  getTour(code: string, locale: Locale, options?: CallOptions): Promise<Tour>;
  listSimilar(code: string, options?: CallOptions): Promise<ListingCard[]>;
  listAreas(cityId: string, options?: CallOptions): Promise<Area[]>;
  createLead(request: CreateLeadRequest, options: WriteOptions): Promise<CreateLeadResponse>;
  createSubmission(
    request: CreateSubmissionRequest,
    options: WriteOptions,
  ): Promise<CreateSubmissionResponse>;
};

export type SendPartOptions = CallOptions & {
  /** How many bytes of this part are on their way so far. */
  readonly onProgress?: (bytes: number) => void;
};

/**
 * The files of a house. A file goes to storage in parts through signed links; the worker then
 * checks it, and it is `ready` or `failed` a little later (`listListingMedia`).
 */
export type StaffMediaApi = {
  /** Every file in any status. Documents only for those who may open them. */
  readonly listListingMedia: (listingId: string, options?: CallOptions) => Promise<StaffMedia[]>;
  readonly startMediaUpload: (
    listingId: string,
    request: StartMediaUploadRequest,
    options?: CallOptions,
  ) => Promise<MediaUpload>;
  /** The owner's signed agreement, kept private; the newest one that is ready is the current one. */
  readonly startAgreementUpload: (
    listingId: string,
    request: StartAgreementUploadRequest,
    options?: CallOptions,
  ) => Promise<MediaUpload>;
  /** Links for the parts storage does not have yet; none when all are sent. */
  readonly renewUploadLinks: (mediaId: string, options?: CallOptions) => Promise<MediaUploadLinks>;
  /** Sends one part to its link. `FORBIDDEN` means the link ran out: ask for new ones. */
  readonly sendUploadPart: (url: string, part: Blob, options?: SendPartOptions) => Promise<void>;
  readonly completeUpload: (mediaId: string, options?: CallOptions) => Promise<StaffMedia>;
  /** Processes a file again that failed with `processing_failed`. */
  readonly retryMedia: (mediaId: string, options?: CallOptions) => Promise<StaffMedia>;
  readonly removeMedia: (mediaId: string, options?: CallOptions) => Promise<void>;
  /**
   * A private document's bytes. Its signed link stays inside the adapter, so no page, address bar,
   * cache or log ever holds it. Every opening is written to the audit log.
   */
  readonly readDocument: (mediaId: string, options?: CallOptions) => Promise<Blob>;
};

/**
 * A tour from a Pano2VR output folder: `pano.xml` starts the import, its answer lists each room's
 * files, and every room goes up as one room pack (`sendUploadPart`, `completeUpload`). Once every
 * room is ready the house's draft tour is built; what customers see changes only when it is
 * published.
 */
export type StaffTourImportApi = {
  /** The house's import under way, or how its last one ended. Null when it never had one. */
  readonly getTourImport: (listingId: string, options?: CallOptions) => Promise<TourImport | null>;
  /**
   * Starts an import, or goes on with the one under way when it was started with this same
   * `pano.xml`, so a retry or a page opened again is safe. Another folder is refused meanwhile.
   */
  readonly startTourImport: (
    listingId: string,
    request: StartTourImportRequest,
    options?: CallOptions,
  ) => Promise<TourImportPlan>;
  readonly cancelTourImport: (importId: string, options?: CallOptions) => Promise<TourImport>;
  /** Also sends a room again that failed or was left unfinished. */
  readonly startTourRoomUpload: (
    importId: string,
    roomId: string,
    request: StartTourRoomUploadRequest,
    options?: CallOptions,
  ) => Promise<MediaUpload>;
};

/** What the dashboard reads and writes. Every write sends the version it read. */
export type StaffApi = StaffMediaApi &
  StaffTourImportApi & {
    getOverview(options?: CallOptions): Promise<Overview>;
    listListings(
      query: StaffListingQuery,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<StaffListing>>;
    getListing(id: string, options?: CallOptions): Promise<StaffListing>;
    /** A new house takes a code, so the key makes a retried send add it only once. */
    createListing(listing: ListingWrite, options: WriteOptions): Promise<StaffListing>;
    saveListing(
      id: string,
      request: SaveListingRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    changeListingStatus(
      id: string,
      request: ChangeListingStatusRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    /** Every changed part of the price is kept in the house's price history. */
    setListingPrices(
      id: string,
      request: SetListingPricesRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    /** Only a published or reserved house gets a Featured place, for at most a year ahead. */
    featureListing(
      id: string,
      request: FeatureListingRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    unfeatureListing(
      id: string,
      request: UnfeatureListingRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    /** Gives the house to an active photographer, who then sees it, or to nobody. */
    assignPhotographer(
      id: string,
      request: AssignPhotographerRequest,
      options?: CallOptions,
    ): Promise<StaffListing>;
    /** Who the house can go to, and who has it. Those who may not assign get only the latter. */
    listHousePhotographers(id: string, options?: CallOptions): Promise<HousePhotographer[]>;
    /** The house's price history, newest change first. */
    listListingPrices(
      id: string,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<PriceChange>>;
    /** Who changed the house, when and what, newest change first. */
    listListingHistory(
      id: string,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<ListingHistoryEntry>>;
    /** The first photo is the cover. Answers the new order and the house's version after it. */
    reorderListingPhotos(
      id: string,
      request: ReorderListingPhotosRequest,
      options?: CallOptions,
    ): Promise<PhotoOrder>;
    /** Null when the house has no tour yet. */
    getTour(listingId: string, options?: CallOptions): Promise<StaffTour | null>;
    /** Saves the draft. A house gets its first tour from an import. */
    saveTour(
      listingId: string,
      request: SaveTourRequest,
      options?: CallOptions,
    ): Promise<StaffTour>;
    /** Customers see what was published last. Only an owner or an admin publishes or hides. */
    changeTourStatus(
      listingId: string,
      request: ChangeTourStatusRequest,
      options?: CallOptions,
    ): Promise<StaffTour>;
    listSubmissions(
      query: StaffSubmissionQuery,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<StaffSubmission>>;
    getSubmission(id: string, options?: CallOptions): Promise<StaffSubmission>;
    updateSubmission(
      id: string,
      request: UpdateSubmissionRequest,
      options?: CallOptions,
    ): Promise<StaffSubmission>;
    listLeads(
      query: StaffLeadQuery,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<StaffLead>>;
    getLead(id: string, options?: CallOptions): Promise<StaffLead>;
    updateLead(id: string, request: UpdateLeadRequest, options?: CallOptions): Promise<StaffLead>;
    listHomeSections(options?: CallOptions): Promise<StaffHomeSection[]>;
    /** A null id adds a new section. */
    saveHomeSection(
      id: string | null,
      request: SaveHomeSectionRequest,
      options?: CallOptions,
    ): Promise<StaffHomeSection>;
    reorderHomeSections(
      request: ReorderHomeSectionsRequest,
      options?: CallOptions,
    ): Promise<StaffHomeSection[]>;
    /** Every area, or one city and the areas inside it; archived ones included. */
    listAreas(query: StaffAreaQuery, options?: CallOptions): Promise<StaffArea[]>;
    createArea(request: CreateAreaRequest, options?: CallOptions): Promise<StaffArea>;
    /** Sends the version that was read; someone else's newer save answers VERSION_CONFLICT. */
    updateArea(id: string, request: UpdateAreaRequest, options?: CallOptions): Promise<StaffArea>;
    /** Archives an area, or brings it back. */
    setAreaArchived(
      id: string,
      request: ArchiveAreaRequest,
      options?: CallOptions,
    ): Promise<StaffArea>;
    listTeam(options?: CallOptions): Promise<StaffMember[]>;
    inviteStaff(request: InviteStaffRequest, options?: CallOptions): Promise<StaffMember>;
    updateStaff(
      id: string,
      request: UpdateStaffRequest,
      options?: CallOptions,
    ): Promise<StaffMember>;
    /** Owner only: emails the member a link to set a new password (outside their reset cap). */
    sendPasswordLink(id: string, options?: CallOptions): Promise<void>;
    getSettings(options?: CallOptions): Promise<StaffSettings>;
    updateSettings(request: UpdateSettingsRequest, options?: CallOptions): Promise<StaffSettings>;
    listActivity(
      query: ActivityQuery,
      page: PageRequest,
      options?: CallOptions,
    ): Promise<Page<ActivityEntry>>;
  };

/**
 * The one way apps reach the API: the sample adapter (`./sample`) or the HTTP adapter (`./http`),
 * both checked by the same contract suites (`./testing`).
 */
export type UplinkApi = { readonly public: PublicApi; readonly staff: StaffApi };
