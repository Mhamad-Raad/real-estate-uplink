import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { TeamBoard } from './team-board';

export const TeamPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.team')} />
      <TeamBoard />
    </>
  );
};
