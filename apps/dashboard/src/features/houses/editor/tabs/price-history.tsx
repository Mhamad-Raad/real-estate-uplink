'use client';

import { useListingPrices } from '@uplink/api-client';
import type { PriceChange } from '@uplink/contracts';
import { formatDate, formatMoney, formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useUiLocale } from '@/lib/use-ui-locale';
import { ErrorState, LoadMore, Skeleton } from '@/ui';
import { FormSection } from '../form-section';

const Change = ({ change }: { readonly change: PriceChange }) => {
  const { t } = useTranslation();
  const locale = useUiLocale();
  const valueText = (value: number | null) => {
    if (value === null) return t('dashboardHouses.history.noValue');
    return change.field === 'months'
      ? formatNumber(value)
      : formatMoney({ amount: value, currency: change.currency }, locale);
  };
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line py-3 last:border-b-0">
      <p className="text-body text-text-2">
        <span className="text-body-strong text-text">
          {t(`dashboardHouses.history.fields.${change.field}`)}
        </span>
        {': '}
        {t('dashboardHouses.history.change', {
          before: valueText(change.oldValue),
          after: valueText(change.newValue),
        })}
      </p>
      <time dateTime={change.changedAt} className="text-caption text-text-3">
        {formatDate(new Date(change.changedAt), locale)}
      </time>
    </li>
  );
};

/** Every change of the house's price, newest first; nothing when none was kept yet. */
export const PriceHistory = ({ listingId }: { readonly listingId: string }) => {
  const { t } = useTranslation();
  const history = useListingPrices(listingId);
  if (history.isPending) return <Skeleton className="h-32 w-full rounded-card" />;
  if (history.data === undefined) {
    return (
      <ErrorState
        onRetry={() => {
          void history.refetch();
        }}
      />
    );
  }
  const changes = history.data.pages.flatMap(({ items }) => items);
  if (changes.length === 0) return null;
  return (
    <FormSection title={t('dashboardHouses.history.pricesHeading')} isWide>
      <ol>
        {changes.map((change) => (
          <Change key={change.id} change={change} />
        ))}
      </ol>
      <LoadMore list={history} label={t('dashboardHouses.history.more')} />
    </FormSection>
  );
};
