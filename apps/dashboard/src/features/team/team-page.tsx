import { getTranslate } from '@/lib/translate';
import { ComingSoon } from '@/ui';

export const TeamPage = async () => {
  const t = await getTranslate();
  return <ComingSoon title={t('dashboard.nav.team')} />;
};
