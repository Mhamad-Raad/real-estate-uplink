import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { OverviewDashboard } from './overview-dashboard';

export const OverviewPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.overview')} />
      <OverviewDashboard />
    </>
  );
};
