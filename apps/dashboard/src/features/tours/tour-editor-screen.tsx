'use client';

import { useStaffListings, useStaffTour } from '@uplink/api-client';
import { listingCodeSchema, type StaffListing } from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { buttonStyles, EmptyState, ErrorState, PageHeader, Skeleton } from '@/ui';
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
        <EmptyState
          title={t('dashboardTours.noTourTitle')}
          body={t('dashboardTours.noTourBody')}
          action={<BackLink />}
        />
      </>
    );
  }
  return (
    <TourWorkspace
      listingId={listing.id}
      code={listing.code}
      saved={tour.data}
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

const FindListing = ({ code, title }: { readonly code: string; readonly title: string }) => {
  const listings = useStaffListings({ q: code });
  if (listings.isPending) return <Loading title={title} />;
  if (listings.data === undefined) {
    return (
      <>
        <PageHeader title={title} />
        <ErrorState onRetry={() => void listings.refetch()} />
      </>
    );
  }
  const listing = listings.data.pages
    .flatMap(({ items }) => items)
    .find((item) => item.code === code);
  if (!listing) return <NotFound title={title} />;
  return <ListingTour listing={listing} title={title} />;
};

/** Finds the house by the code in the address, then opens its tour. */
export const TourEditorScreen = ({ code }: { readonly code: string }) => {
  const { t } = useTranslation();
  const title = t('dashboardTours.editorTitle', { code: isolateLtr(code) });
  // A code that cannot exist is not worth a search.
  if (!listingCodeSchema.safeParse(code).success) return <NotFound title={title} />;
  return <FindListing code={code} title={title} />;
};
