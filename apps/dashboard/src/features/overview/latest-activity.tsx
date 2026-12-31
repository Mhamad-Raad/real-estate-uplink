'use client';

import { useActivity } from '@uplink/api-client';
import { type ActivityEntry, listingCodeSchema, type Page } from '@uplink/contracts';
import { formatDate, isolate, isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonStyles, cn, ErrorState, focusRing, Skeleton } from '@/ui';
import { useLocale } from '@/lib/use-locale';

const SHOWN = 6;

/** Houses and tours are known by their code, so their line links to the page that edits them. */
const EntryLabel = ({ entry }: { readonly entry: ActivityEntry }) => {
  // The settings are one record; its stored label is not a word for people.
  if (entry.entity === 'settings') return null;
  const isCode = listingCodeSchema.safeParse(entry.entityLabel).success;
  if (!isCode) return <span>{isolate(entry.entityLabel)}</span>;
  const code = encodeURIComponent(entry.entityLabel);
  const label = isolateLtr(entry.entityLabel);
  // Taller than its line, for a thumb, without moving the lines apart.
  const linkStyles = cn(
    '-my-2.5 inline-block py-2.5 text-accent underline-offset-4 hover:underline',
    focusRing,
  );
  switch (entry.entity) {
    case 'listing':
      return (
        <Link href={`/houses/${code}`} className={linkStyles}>
          {label}
        </Link>
      );
    case 'tour':
      return (
        <Link href={`/tours/${code}`} className={linkStyles}>
          {label}
        </Link>
      );
    default:
      return <span>{label}</span>;
  }
};

const Entry = ({ entry }: { readonly entry: ActivityEntry }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <li className="flex flex-col gap-1 py-3">
      <span className="text-body-strong">
        {t(`dashboardOverview.activity.actions.${entry.action}`)}
        {' · '}
        <span className="font-normal text-text-2">
          {t(`dashboardOverview.activity.entities.${entry.entity}`)} <EntryLabel entry={entry} />
        </span>
      </span>
      <span className="text-caption text-text-3">
        {t('dashboardOverview.activity.by', { name: isolate(entry.actor.name) })}
        {' · '}
        <time dateTime={entry.at}>{formatDate(new Date(entry.at), locale)}</time>
      </span>
    </li>
  );
};

export const LatestActivity = ({
  initialPage,
}: {
  readonly initialPage: Page<ActivityEntry> | undefined;
}) => {
  const { t } = useTranslation();
  const headingId = useId();
  const activity = useActivity({}, initialPage);
  const entries = activity.data?.pages[0]?.items.slice(0, SHOWN);
  return (
    <section
      aria-labelledby={headingId}
      aria-busy={activity.isPending || undefined}
      className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="text-title-3">
          {t('dashboardOverview.activity.title')}
        </h2>
        <Link href="/activity" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
          {t('dashboardOverview.activity.seeAll')}
        </Link>
      </div>
      {activity.isError && entries === undefined ? (
        <ErrorState
          onRetry={() => {
            void activity.refetch();
          }}
        />
      ) : entries === undefined ? (
        <ul aria-hidden className="flex flex-col gap-4 py-3">
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="flex flex-col gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </li>
          ))}
        </ul>
      ) : entries.length === 0 ? (
        <p className="py-6 text-body text-text-3">{t('dashboardOverview.activity.empty')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
};
