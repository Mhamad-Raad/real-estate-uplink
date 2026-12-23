import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { LeadsBoard } from './leads-board';

export const LeadsPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.leads')} />
      <LeadsBoard />
    </>
  );
};
