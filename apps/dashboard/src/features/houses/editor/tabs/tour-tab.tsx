'use client';

import { useStaffTour } from '@uplink/api-client';
import type { StaffListing } from '@uplink/contracts';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { Badge, buttonStyles, EmptyState, ErrorState, Skeleton } from '@/ui';
import { TourImport } from '../../../tour-import';
import { FormSection } from '../form-section';

/** The tour is built in the tour editor; this tab says how far it is and leads there. */
export const TourTab = ({ listing }: { readonly listing: StaffListing }) => {
  const { t } = useTranslation();
  const tour = useStaffTour(listing.id);
  const canBuild = useCan('buildTours');
  const link = (
    <Link
      href={`/tours/${encodeURIComponent(listing.code)}`}
      className={buttonStyles({ variant: 'primary' })}
    >
      {t('dashboardTours.edit', { code: isolateLtr(listing.code) })}
    </Link>
  );
  if (tour.isPending) return <Skeleton className="h-40 w-full rounded-card" />;
  if (tour.data === undefined) {
    return (
      <ErrorState
        onRetry={() => {
          void tour.refetch();
        }}
      />
    );
  }
  if (tour.data === null) {
    if (canBuild) return <TourImport listing={listing} tour={null} />;
    return (
      <EmptyState
        title={t('dashboardHouses.tour.noneTitle')}
        body={t('dashboardTours.noTourBody')}
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <FormSection title={t('dashboardHouses.tour.heading')} isWide>
        <dl className="flex flex-wrap gap-6">
          <div className="flex flex-col gap-1">
            <dt className="text-caption text-text-3">{t('dashboardHouses.tour.statusLabel')}</dt>
            <dd className="flex flex-wrap gap-2">
              <Badge tone={tour.data.status === 'published' ? 'success' : 'neutral'}>
                {t(`dashboardTours.status.${tour.data.status}`)}
              </Badge>
              {tour.data.hasUnpublishedChanges && (
                <Badge tone="warning">{t('dashboardTours.changesHidden')}</Badge>
              )}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="sr-only">{t('dashboardHouses.tour.heading')}</dt>
            <dd className="text-body text-text-2">
              {t('dashboardHouses.tour.rooms', { rooms: formatNumber(tour.data.scenes.length) })}
            </dd>
          </div>
        </dl>
        <div>{link}</div>
      </FormSection>
      <TourImport listing={listing} tour={tour.data} />
    </div>
  );
};
