import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { SubmissionsBoard } from './submissions-board';

export const SubmissionsPage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboard.nav.submissions')} />
      <SubmissionsBoard />
    </>
  );
};
