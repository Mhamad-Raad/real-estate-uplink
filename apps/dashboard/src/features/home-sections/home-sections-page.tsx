import { getTranslate } from '@/lib/translate';
import { ComingSoon } from '@/ui';

export const HomeSectionsPage = async () => {
  const t = await getTranslate();
  return <ComingSoon title={t('dashboard.nav.homeSections')} />;
};
