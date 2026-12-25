'use client';

import { useStaffListings } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/use-locale';
import {
  Badge,
  Button,
  buttonStyles,
  EmptyState,
  ErrorState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/ui';

const ALL = {};

const LoadingRows = () => (
  <div aria-hidden className="flex flex-col gap-2">
    {[0, 1, 2, 3, 4, 5].map((row) => (
      <Skeleton key={row} className="h-10" />
    ))}
  </div>
);

/** Every house with whether it has a tour, and the way into its editor. */
export const TourList = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  const listings = useStaffListings(ALL);
  if (listings.isPending) {
    return (
      <div aria-busy>
        <span role="status" className="sr-only">
          {t('states.loading')}
        </span>
        <LoadingRows />
      </div>
    );
  }
  if (listings.isError) return <ErrorState onRetry={() => void listings.refetch()} />;
  const rows = listings.data.pages.flatMap(({ items }) => items);
  if (rows.length === 0) {
    return (
      <EmptyState
        title={t('dashboardTours.list.emptyTitle')}
        body={t('dashboardTours.list.emptyBody')}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Table label={t('dashboardTours.list.label')}>
        <TableHead>
          <tr>
            <TableHeader>{t('dashboardTours.list.code')}</TableHeader>
            <TableHeader>{t('dashboardTours.list.house')}</TableHeader>
            <TableHeader>{t('dashboardTours.list.tour')}</TableHeader>
            <TableHeader>
              <span className="sr-only">{t('dashboardTours.list.tour')}</span>
            </TableHeader>
          </tr>
        </TableHead>
        <TableBody>
          {rows.map((listing) => (
            <TableRow key={listing.id}>
              <TableCell className="font-mono whitespace-nowrap">
                {isolateLtr(listing.code)}
              </TableCell>
              <TableCell dir="auto">{pickText(listing.title, locale)}</TableCell>
              <TableCell>
                <Badge tone={listing.tourId === null ? 'neutral' : 'accent'}>
                  {t(
                    listing.tourId === null
                      ? 'dashboardTours.list.none'
                      : 'dashboardTours.list.has',
                  )}
                </Badge>
              </TableCell>
              <TableCell className="text-end">
                <Link
                  href={`/tours/${encodeURIComponent(listing.code)}`}
                  className={buttonStyles({ variant: 'ghost', size: 'sm' })}
                >
                  {t('dashboardTours.edit', { code: isolateLtr(listing.code) })}
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {listings.hasNextPage && (
        <Button
          variant="secondary"
          className="self-center"
          isLoading={listings.isFetchingNextPage}
          onClick={() => void listings.fetchNextPage()}
        >
          {t('dashboardTours.list.more')}
        </Button>
      )}
    </div>
  );
};
