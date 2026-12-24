import type { UplinkApi } from '@uplink/api-client';
import type { HttpApi } from '@uplink/api-client/http';

/**
 * What the API already serves (areas and settings) comes from it; everything else stays on sample
 * data until its routes exist, the team page included (there is no team list route yet, and its
 * writes must not reach real members from a sample list).
 */
export const withRealStaff = (sample: UplinkApi, http: HttpApi): UplinkApi => ({
  public: sample.public,
  staff: {
    ...sample.staff,
    listAreas: http.staff.listAreas,
    createArea: http.staff.createArea,
    updateArea: http.staff.updateArea,
    setAreaArchived: http.staff.setAreaArchived,
    getSettings: http.staff.getSettings,
    updateSettings: http.staff.updateSettings,
  },
});
