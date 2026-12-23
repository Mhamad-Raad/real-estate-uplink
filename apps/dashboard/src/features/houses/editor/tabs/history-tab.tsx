'use client';

import { useActivity } from '@uplink/api-client';
import type { ActivityEntry, Currency, StaffListing } from '@uplink/contracts';
import { formatDate } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, ErrorState, Skeleton } from '@/ui';
import { FormSection } from '../form-section';
import { useUiLocale } from '@/lib/use-ui-locale';
import { changeText } from './history-change';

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
export const HistoryTab = ({ listing }: { readonly listing: StaffListing }) => {
  const { t } = useTranslation();
  const history = useActivity({ entity: 'listing', entityId: listing.id });
  if (history.isPending) {
    return (
      <div aria-busy className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-16 w-full" />
        ))}
      </div>
    );
  }
  if (history.isError) {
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
      {history.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            isLoading={history.isFetchingNextPage}
            onClick={() => {
              void history.fetchNextPage();
            }}
          >
            {t('dashboardHouses.history.more')}
          </Button>
        </div>
      )}
    </FormSection>
  );
};
