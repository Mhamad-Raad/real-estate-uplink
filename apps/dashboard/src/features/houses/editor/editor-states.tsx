'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { buttonStyles, EmptyState, Skeleton } from '@/ui';

/** Shaped like a tab's form: a few sections of fields. */
export const EditorSkeleton = () => {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('states.loading')} className="flex flex-col gap-6">
      {[0, 1].map((section) => (
        <div
          key={section}
          className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5"
        >
          <Skeleton className="h-6 w-40" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((field) => (
              <div key={field} className="flex flex-col gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-11 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export const HouseNotFound = () => {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('dashboardHouses.notFound.title')}
      body={t('dashboardHouses.notFound.body')}
      action={
        <Link href="/houses" className={buttonStyles({ variant: 'secondary' })}>
          {t('dashboardHouses.notFound.back')}
        </Link>
      }
    />
  );
};
