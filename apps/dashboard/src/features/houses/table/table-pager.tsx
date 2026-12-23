'use client';

import { formatNumber } from '@uplink/i18n';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';

type TablePagerProps = {
  /** The first and last house on this page, counted from 1. */
  readonly from: number;
  readonly to: number;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  /** The next page is on its way from the API. */
  readonly isLoadingNext: boolean;
  readonly hasNextFailed: boolean;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
};

/** Where you are in the list, and the way to the pages before and after. */
export const TablePager = ({
  from,
  to,
  canPrevious,
  canNext,
  isLoadingNext,
  hasNextFailed,
  onPrevious,
  onNext,
}: TablePagerProps) => {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('dashboardHousesTable.pager.label')}
      className="mt-4 flex flex-wrap items-center justify-between gap-3"
    >
      <p role="status" className="text-caption text-text-3">
        {t('dashboardHousesTable.pager.showing', {
          from: formatNumber(from),
          to: formatNumber(to),
        })}
      </p>
      {hasNextFailed && (
        <p role="alert" className="text-caption text-danger">
          {t('dashboardHousesTable.pager.nextFailed')}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="icon"
          disabled={!canPrevious}
          onClick={onPrevious}
          aria-label={t('dashboardHousesTable.pager.previous')}
        >
          {/* Points back along the reading direction, so it flips in right-to-left. */}
          <ChevronLeft aria-hidden className="size-5 rtl:rotate-180" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          disabled={!canNext}
          isLoading={isLoadingNext}
          onClick={onNext}
          aria-label={t('dashboardHousesTable.pager.next')}
        >
          <ChevronRight aria-hidden className="size-5 rtl:rotate-180" />
        </Button>
      </div>
    </nav>
  );
};
