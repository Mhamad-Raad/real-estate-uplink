import { FIRST_PAGE } from '@uplink/api-client';
import { getServerApi } from '@/lib/server-api';
import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { OverviewDashboard } from './overview-dashboard';

/**
 * The numbers and the latest activity are loaded on the server, so the first paint already shows
 * them instead of waiting for the scripts and a second request. The hooks take them over in the
 * browser and refresh them from there. A failed load here shows the page's error state.
 */
export const OverviewPage = async () => {
  const api = await getServerApi();
  const [t, overview, activity] = await Promise.all([
    getTranslate(),
    api.staff.getOverview(),
    api.staff.listActivity({}, FIRST_PAGE),
  ]);
  return (
    <>
      <PageHeader title={t('dashboard.nav.overview')} />
      <OverviewDashboard initialOverview={overview} initialActivity={activity} />
    </>
  );
};
