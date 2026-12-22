import { getTranslate } from '@/lib/translate';
import { ComingSoon } from '@/ui';

export const LeadsPage = async () => {
  const t = await getTranslate();
  return <ComingSoon title={t('dashboard.nav.leads')} />;
};
