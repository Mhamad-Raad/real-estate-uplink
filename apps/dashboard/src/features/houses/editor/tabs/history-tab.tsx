'use client';

import { useActivity, useListingPrices } from '@uplink/api-client';
import type { ActivityEntry, Currency, StaffListing } from '@uplink/contracts';
import { formatDate } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, Skeleton, LoadMore } from '@/ui';
import { FormSection } from '../form-section';
import { useUiLocale } from '@/lib/use-ui-locale';
import { changeText } from './history-change';
import { PriceHistory } from './price-history';

const Entry = ({
  entry,
  currency,
}: {
  readonly entry: ActivityEntry;
  readonly currency: Currency;
}) => {
  const { t } = useTranslation();
  const locale = useUiLocale();
  const changes = entry.changes.flatMap(
    (change) => changeText(change, { t, locale, currency }) ?? [],
  );
  const isPrice = entry.action === 'change_price';
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={isPrice ? 'text-body-strong text-accent' : 'text-body-strong text-text'}>
          {t(`dashboardHouses.history.actions.${entry.action}`)}
        </p>
        <time dateTime={entry.at} className="text-caption text-text-3">
          {formatDate(new Date(entry.at), locale)}
        </time>
      </div>
      <p className="text-caption text-text-3">
        {t('dashboardHouses.history.by', { name: entry.actor.name })}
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

/** Every change to the house, newest first: prices, status, edits and photo order. */
const ActivityHistory = ({ listing }: { readonly listing: StaffListing }) => {
  const { t } = useTranslation();
  const history = useActivity({ entity: 'listing', entityId: listing.id });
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
  if (entries.length === 0) {
    // A house past its first version did change: the log just does not hold it (no log route yet).
    if (listing.version > 1) {
      return <p className="text-body text-text-2">{t('dashboardHouses.history.pricesOnly')}</p>;
    }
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
          <Entry key={entry.id} entry={entry} currency={listing.price.currency} />
        ))}
      </ol>
      <LoadMore list={history} label={t('dashboardHouses.history.more')} />
    </FormSection>
  );
};

export const HistoryTab = ({ listing }: { readonly listing: StaffListing }) => (
  <div className="flex flex-col gap-6">
    <PriceHistory listingId={listing.id} />
    <ActivityHistory listing={listing} />
  </div>
);
