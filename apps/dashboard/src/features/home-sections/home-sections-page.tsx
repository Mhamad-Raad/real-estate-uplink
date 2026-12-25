import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { HomeSectionsBoard } from './home-sections-board';

export const HomeSectionsPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.homeSections')} />
      <HomeSectionsBoard />
    </>
  );
};
