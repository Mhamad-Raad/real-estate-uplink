import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { ActivityLog } from './activity-log';

export const ActivityPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.activity')} />
      <ActivityLog />
    </>
  );
};
