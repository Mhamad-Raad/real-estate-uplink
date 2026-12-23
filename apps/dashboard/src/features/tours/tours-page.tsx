import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { TourList } from './tour-list';

export const ToursPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.tours')} />
      <TourList />
    </>
  );
};
