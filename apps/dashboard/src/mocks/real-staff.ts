import type { UplinkApi } from '@uplink/api-client';
import type { HttpApi } from '@uplink/api-client/http';

/**
 * What the API already serves (houses, areas and settings) comes from it; everything else stays on
 * sample data until its routes exist, the team page included (there is no team list route yet, and
 * its writes must not reach real members from a sample list).
 */
export const withRealStaff = (sample: UplinkApi, http: HttpApi): UplinkApi => ({
  public: sample.public,
  staff: {
    ...sample.staff,
    listListings: http.staff.listListings,
    getListing: http.staff.getListing,
    createListing: http.staff.createListing,
    saveListing: http.staff.saveListing,
    changeListingStatus: http.staff.changeListingStatus,
    setListingPrices: http.staff.setListingPrices,
    featureListing: http.staff.featureListing,
    unfeatureListing: http.staff.unfeatureListing,
    listListingPrices: http.staff.listListingPrices,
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
    // The API has no tours yet, so no real house has one; the samples do not know these houses.
    getTour: () => Promise.resolve(null),
    listAreas: http.staff.listAreas,
    createArea: http.staff.createArea,
    updateArea: http.staff.updateArea,
    setAreaArchived: http.staff.setAreaArchived,
    getSettings: http.staff.getSettings,
    updateSettings: http.staff.updateSettings,
  },
});
