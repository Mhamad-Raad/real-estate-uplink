import { Suspense } from 'react';
import { readPreferences } from '@/lib/read-preferences';
import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { AddHouseLink } from './table/add-house-link';
import { HousesTable } from './table/houses-table';
import { TableSkeleton } from './table/table-skeleton';

/** The Houses table. Its filters live in the URL, which the table reads in the browser. */
export const HousesPage = async () => {
  const [t, { locale }] = await Promise.all([getTranslate(), readPreferences()]);
  return (
    <>
      <PageHeader title={t('dashboard.nav.houses')}>
        <AddHouseLink />
      </PageHeader>
      <Suspense fallback={<TableSkeleton loading={t('states.loading')} />}>
        <HousesTable locale={locale} />
      </Suspense>
    </>
  );
};
