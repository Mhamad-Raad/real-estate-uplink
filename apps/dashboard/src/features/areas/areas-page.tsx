import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { AreasBoard } from './areas-board';

export const AreasPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.areas')} />
      <AreasBoard />
    </>
  );
};
