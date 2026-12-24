'use client';

import { useTranslation } from 'react-i18next';
import { cn } from './cn';
import { Skeleton } from './skeleton';

/**
 * Skeleton rows in the shape of a table or a list while it loads, with one "Loading" for screen
 * readers instead of a row of empty shapes.
 */
export const LoadingRows = ({
  rows = 6,
  className,
}: {
  readonly rows?: number;
  readonly className?: string;
}) => {
  const { t } = useTranslation();
  return (
    <div aria-busy className="flex flex-col gap-2">
      <span role="status" className="sr-only">
        {t('states.loading')}
      </span>
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className={cn('h-10', className)} />
      ))}
    </div>
  );
};
