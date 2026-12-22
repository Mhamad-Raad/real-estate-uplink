import { getTranslate } from '@/lib/translate';
import { ComingSoon } from '@/ui';

export const ActivityPage = async () => {
  const t = await getTranslate();
  return <ComingSoon title={t('dashboard.nav.activity')} />;
};
