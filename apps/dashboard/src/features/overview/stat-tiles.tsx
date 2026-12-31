'use client';

import type { Overview } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import type { Route } from 'next';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { cn, focusRing, Skeleton } from '@/ui';
import { counters } from './overview-numbers';

type CounterKey = keyof ReturnType<typeof counters>;

const TILES: readonly { readonly key: CounterKey; readonly href?: Route }[] = [
  { key: 'newLeads', href: '/leads' },
  { key: 'newSubmissions', href: '/submissions' },
  { key: 'publishedHouses', href: '/houses?status=published' },
  { key: 'views' },
];

const tileStyles =
  'flex min-h-28 flex-col justify-between gap-3 rounded-card border border-line bg-surface p-5';

/** The four headline numbers; each one opens the page behind it. */
export const StatTiles = ({ overview }: { readonly overview: Overview | undefined }) => {
  const { t } = useTranslation();
  const values = overview && counters(overview);
  return (
    <ul
      aria-label={t('dashboardOverview.counters.label')}
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      {TILES.map(({ key, href }) => {
        const content = (
          <>
            <span className="text-caption text-text-3">
              {t(`dashboardOverview.counters.${key}`)}
            </span>
            {values === undefined ? (
              <Skeleton className="h-9 w-20" />
            ) : (
              <span className="text-title-1">{formatNumber(values[key])}</span>
            )}
          </>
        );
        return (
          <li key={key}>
            {href === undefined ? (
              <div className={tileStyles}>{content}</div>
            ) : (
              <Link
                href={href}
                className={cn(tileStyles, 'transition-colors hover:border-line-strong', focusRing)}
              >
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
};
