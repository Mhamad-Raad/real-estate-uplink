'use client';

import { useListingHistory, useListingPrices } from '@uplink/api-client';
import type { ListingHistoryEntry, StaffListing } from '@uplink/contracts';
import { formatDateTime } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, Skeleton, LoadMore } from '@/ui';
import { FormSection } from '../form-section';
import { useLocale } from '@/lib/use-locale';
import { changeLines } from './history-change';
import { PriceHistory } from './price-history';

const Entry = ({ entry }: { readonly entry: ListingHistoryEntry }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const changes = changeLines(entry.changes, { t, locale });
  const isPrice = entry.action === 'change_price';
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={isPrice ? 'text-body-strong text-accent' : 'text-body-strong text-text'}>
          {t(`dashboardHouses.history.actions.${entry.action}`)}
        </p>
        <time dateTime={entry.at} className="text-caption text-text-3">
          {formatDateTime(new Date(entry.at), locale)}
        </time>
      </div>
      <p className="text-caption text-text-3">
        {entry.actor === null
          ? t('dashboardHouses.history.bySystem')
          : t('dashboardHouses.history.by', { name: entry.actor.name })}
      </p>
      {changes.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {changes.map((text) => (
            <li key={text} className="text-body text-text-2">
              {text}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};

/** Who changed the house, when and what, newest first. */
const HouseHistory = ({ listing }: { readonly listing: StaffListing }) => {
  const { t } = useTranslation();
  const history = useListingHistory(listing.id);
  const prices = useListingPrices(listing.id);
  if (history.isPending) {
    return (
      <div aria-busy className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  if (history.data === undefined) {
    return (
      <ErrorState
        onRetry={() => {
          void history.refetch();
        }}
      />
    );
  }
  const entries = history.data.pages.flatMap(({ items }) => items);
  if (entries.length === 0 && !history.hasNextPage) {
    // Only once the prices above were read and there are none is it true that nothing changed.
    const hasNoPrices = prices.data?.pages.every(({ items }) => items.length === 0) ?? false;
    if (!hasNoPrices) return null;
    return (
      <EmptyState
        title={t('dashboardHouses.history.emptyTitle')}
        body={t('dashboardHouses.history.emptyBody')}
      />
    );
  }
  return (
    <FormSection title={t('dashboardHouses.history.heading')} isWide>
      <ol>
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} />
        ))}
      </ol>
      <LoadMore list={history} label={t('dashboardHouses.history.more')} />
    </FormSection>
  );
};

export const HistoryTab = ({ listing }: { readonly listing: StaffListing }) => (
  <div className="flex flex-col gap-6">
    <PriceHistory listingId={listing.id} />
    <HouseHistory listing={listing} />
  </div>
);
