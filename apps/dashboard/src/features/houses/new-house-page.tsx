import type { Metadata } from 'next';
import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { NewHouseForm } from './new/new-house-form';

export const newHouseMetadata = async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardHouses.new.title') };
};

export const NewHousePage = async () => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboardHouses.new.title')} />
      <NewHouseForm />
    </>
  );
};
