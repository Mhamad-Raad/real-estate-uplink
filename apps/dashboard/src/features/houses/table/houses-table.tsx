'use client';

import { PAGE_LIMIT, type Locale } from '@uplink/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, ErrorState } from '@/ui';
import { HousesGrid } from './houses-grid';
import { TableFilters } from './table-filters';
import { TablePager } from './table-pager';
import { isFiltered } from './table-query';
import { TableSkeleton } from './table-skeleton';
import { useHousesTable } from './use-houses-table';

const NoHouses = ({
  filtered,
  onClear,
}: {
  readonly filtered: boolean;
  readonly onClear: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t(`dashboardHousesTable.empty.${filtered ? 'filteredTitle' : 'title'}`)}
      body={t(`dashboardHousesTable.empty.${filtered ? 'filteredBody' : 'body'}`)}
      action={
        filtered ? (
          <Button variant="secondary" onClick={onClear}>
            {t('dashboardHousesTable.filters.clear')}
          </Button>
        ) : undefined
      }
    />
  );
};

/** The Houses table with its filters, in every state: loading, failed, empty and full. */
export const HousesTable = ({ locale }: { readonly locale: Locale }) => {
  const { t } = useTranslation();
  const { controls, listings, areas, table, rows, pageIndex, goNext } = useHousesTable(locale);
  const content = (): ReactNode => {
    if (listings.isPending) return <TableSkeleton loading={t('states.loading')} />;
    if (listings.data === undefined) {
      return (
        <ErrorState
          onRetry={() => {
            void listings.refetch();
          }}
        />
      );
    }
    if (rows.length === 0) {
      return <NoHouses filtered={isFiltered(controls.query)} onClear={controls.clear} />;
    }
    const from = pageIndex * PAGE_LIMIT.max + 1;
    return (
      <>
        <HousesGrid table={table} label={t('dashboardHousesTable.label')} />
        <TablePager
          from={from}
          to={from + rows.length - 1}
          canPrevious={table.getCanPreviousPage()}
          canNext={table.getCanNextPage()}
          isLoadingNext={listings.isFetchingNextPage}
          hasNextFailed={listings.isFetchNextPageError}
          onPrevious={() => {
            table.previousPage();
          }}
          onNext={() => {
            void goNext();
          }}
        />
      </>
    );
  };
  return (
    <>
      <TableFilters controls={controls} areas={areas} locale={locale} />
      {content()}
    </>
  );
};
