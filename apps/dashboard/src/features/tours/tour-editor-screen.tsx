'use client';

import { useStaffTour } from '@uplink/api-client';
import { listingCodeSchema, type StaffListing } from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useDropMissingHouse, useHouseByCode } from '@/lib/use-house-by-code';
import { buttonStyles, EmptyState, ErrorState, PageHeader, Skeleton } from '@/ui';
import { TourImport } from '../tour-import';
import { TourWorkspace } from './tour-workspace';

const EditorSkeleton = () => (
  <div aria-hidden className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div className="flex flex-col gap-4">
      <Skeleton className="h-11 w-96 max-w-full" />
      <Skeleton className="aspect-video w-full rounded-card" />
    </div>
    <div className="flex flex-col gap-2">
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} className="h-13" />
      ))}
    </div>
  </div>
);

const Loading = ({ title }: { readonly title: string }) => {
  const { t } = useTranslation();
  return (
    <div aria-busy>
      <PageHeader title={title} />
      <span role="status" className="sr-only">
        {t('states.loading')}
      </span>
      <EditorSkeleton />
    </div>
  );
};

const BackLink = () => {
  const { t } = useTranslation();
  return (
    <Link href="/tours" className={buttonStyles({ variant: 'secondary' })}>
      {t('dashboardTours.backToList')}
    </Link>
  );
};

const ListingTour = ({
  listing,
  title,
}: {
  readonly listing: StaffListing;
  readonly title: string;
}) => {
  const { t } = useTranslation();
  const tour = useStaffTour(listing.id);
  const canBuild = useCan('buildTours');
  if (tour.isPending) return <Loading title={title} />;
  if (tour.data === undefined) {
    return (
      <>
        <PageHeader title={title} />
        <ErrorState onRetry={() => void tour.refetch()} />
      </>
    );
  }
  if (tour.data === null) {
    return (
      <>
        <PageHeader title={title} />
        {canBuild ? (
          <TourImport listing={listing} tour={null} />
        ) : (
          <EmptyState
            title={t('dashboardTours.noTourTitle')}
            body={t('dashboardTours.noTourBody')}
            action={<BackLink />}
          />
        )}
      </>
    );
  }
  return (
    <TourWorkspace
      listingId={listing.id}
      code={listing.code}
      saved={tour.data}
      newerFolder={<TourImport listing={listing} tour={tour.data} />}
      reload={async () => {
        const fresh = await tour.refetch();
        // After a failed read the old tour is still there; taking it would drop the changes.
        return fresh.isSuccess ? fresh.data : undefined;
      }}
    />
  );
};

const NotFound = ({ title }: { readonly title: string }) => {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        title={t('dashboardTours.notFoundTitle')}
        body={t('dashboardTours.notFoundBody')}
        action={<BackLink />}
      />
    </>
  );
};

/** Finds the house by the code in the address, then opens its tour. */
export const TourEditorScreen = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const title = t('dashboardTours.editorTitle', { code: isolateLtr(code) });
  const lookup = useHouseByCode(listingCodeSchema.safeParse(code).success ? code : undefined);
  useDropMissingHouse(code, lookup);
  switch (lookup.status) {
    case 'looking':
      return <Loading title={title} />;
    case 'failed':
      return (
        <>
          <PageHeader title={title} />
          <ErrorState onRetry={lookup.retry} />
        </>
      );
    case 'found':
      return <ListingTour listing={lookup.house} title={title} />;
    // A code that cannot exist is not worth a search.
    case 'idle':
    case 'missing':
      return <NotFound title={title} />;
  }
};
