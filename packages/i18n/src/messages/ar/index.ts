import type { ckb } from '../ckb/index.ts';
import type { LocaleMessages } from '../locale-messages.ts';
import { composeMessages } from '../compose.ts';
import { common } from './common.ts';
import { onboarding } from './onboarding.ts';
import { home } from './home.ts';
import { search } from './search.ts';
import { map } from './map.ts';
import { listing } from './listing.ts';
import { tour } from './tour.ts';
import { tourImport } from './tour-import.ts';
import { contact } from './contact.ts';
import { saved } from './saved.ts';
import { submit } from './submit.ts';
import { settings } from './settings.ts';
import { update } from './update.ts';
import { dashboardShell } from './dashboard-shell.ts';
import { dashboardAuth } from './dashboard-auth.ts';
import { dashboardOverview } from './dashboard-overview.ts';
import { dashboardHouses } from './dashboard-houses.ts';
import { dashboardHousesTable } from './dashboard-houses-table.ts';
import { dashboardTours } from './dashboard-tours.ts';
import { dashboardTourImport } from './dashboard-tour-import.ts';
import { dashboardSubmissions } from './dashboard-submissions.ts';
import { dashboardLeads } from './dashboard-leads.ts';
import { dashboardHomeSections } from './dashboard-home-sections.ts';
import { dashboardAreas } from './dashboard-areas.ts';
import { dashboardTeam } from './dashboard-team.ts';
import { dashboardActivity } from './dashboard-activity.ts';
import { backupEmail } from './backup-email.ts';
import { staffEmail } from './staff-email.ts';
import { dashboardSettings } from './dashboard-settings.ts';
import { dashboardUploads } from './dashboard-uploads.ts';

/** One file per feature, so work on different features touches different files. */
export const arParts = {
  common,
  onboarding,
  home,
  search,
  map,
  listing,
  tour,
  tourImport,
  contact,
  saved,
  submit,
  settings,
  update,
  dashboardShell,
  dashboardAuth,
  dashboardOverview,
  dashboardHouses,
  dashboardHousesTable,
  dashboardTours,
  dashboardTourImport,
  dashboardSubmissions,
  dashboardLeads,
  dashboardHomeSections,
  dashboardAreas,
  dashboardTeam,
  dashboardActivity,
  staffEmail,
  backupEmail,
  dashboardSettings,
  dashboardUploads,
} as const;

export const ar = composeMessages(arParts) satisfies LocaleMessages<typeof ckb, 'ar'>;
