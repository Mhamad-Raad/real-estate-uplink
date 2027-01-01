import type { StaffApi, UplinkApi } from '@uplink/api-client';
import type { HttpApi } from '@uplink/api-client/http';
import type { SampleSection } from '@/lib/sample-sections';

/**
 * The sections still on samples, each with its calls; take a section out when its calls go to the
 * API, and its note goes too. Named one by one: the samples load with the first call, so they
 * cannot be spread. A new method must be put on one side or the other, or this does not compile.
 */
const STILL_SAMPLES = {
  overview: ['getOverview'],
  submissions: ['listSubmissions', 'getSubmission', 'updateSubmission'],
  leads: ['listLeads', 'getLead', 'updateLead'],
  'home-sections': ['listHomeSections', 'saveHomeSection', 'reorderHomeSections'],
  team: ['listTeam', 'inviteStaff', 'updateStaff', 'sendPasswordLink'],
  activity: ['listActivity'],
} as const satisfies Record<SampleSection, readonly (keyof StaffApi)[]>;

export const SAMPLE_SECTIONS = Object.keys(STILL_SAMPLES) as readonly SampleSection[];

const pick = <Api extends object, Name extends keyof Api>(api: Api, names: readonly Name[]) =>
  Object.fromEntries(names.map((name) => [name, api[name]])) as Pick<Api, Name>;

/**
 * What the API already serves (houses, tours, areas and settings) comes from it; everything else stays on
 * sample data until its routes exist, the team page included (there is no team list route yet, and
 * its writes must not reach real members from a sample list).
 */
export const withRealStaff = (sample: UplinkApi, http: HttpApi): UplinkApi => ({
  public: sample.public,
  staff: {
    listListings: http.staff.listListings,
    getListing: http.staff.getListing,
    createListing: http.staff.createListing,
    saveListing: http.staff.saveListing,
    changeListingStatus: http.staff.changeListingStatus,
    setListingPrices: http.staff.setListingPrices,
    featureListing: http.staff.featureListing,
    unfeatureListing: http.staff.unfeatureListing,
    listListingPrices: http.staff.listListingPrices,
    listListingHistory: http.staff.listListingHistory,
    assignPhotographer: http.staff.assignPhotographer,
    listHousePhotographers: http.staff.listHousePhotographers,
    reorderListingPhotos: http.staff.reorderListingPhotos,
    listListingMedia: http.staff.listListingMedia,
    startMediaUpload: http.staff.startMediaUpload,
    startAgreementUpload: http.staff.startAgreementUpload,
    renewUploadLinks: http.staff.renewUploadLinks,
    sendUploadPart: http.staff.sendUploadPart,
    completeUpload: http.staff.completeUpload,
    retryMedia: http.staff.retryMedia,
    removeMedia: http.staff.removeMedia,
    readDocument: http.staff.readDocument,
    getTour: http.staff.getTour,
    saveTour: http.staff.saveTour,
    changeTourStatus: http.staff.changeTourStatus,
    getTourImport: http.staff.getTourImport,
    startTourImport: http.staff.startTourImport,
    cancelTourImport: http.staff.cancelTourImport,
    startTourRoomUpload: http.staff.startTourRoomUpload,
    listAreas: http.staff.listAreas,
    createArea: http.staff.createArea,
    updateArea: http.staff.updateArea,
    setAreaArchived: http.staff.setAreaArchived,
    getSettings: http.staff.getSettings,
    updateSettings: http.staff.updateSettings,
    ...pick(sample.staff, Object.values(STILL_SAMPLES).flat()),
  },
});
