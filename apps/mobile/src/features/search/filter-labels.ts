import { pickText, type Area } from '@uplink/contracts';
import { formatArea, formatMoneyShort, formatNumber, isolate, type Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/locale';
import type { ActiveFilter, SearchFilters } from './filters';

type Bounds = { readonly min?: number | undefined; readonly max?: number | undefined };

const areaName = (id: string, areas: readonly Area[] | undefined, locale: Locale) => {
  const area = areas?.find((one) => one.id === id);
  return area && pickText(area.name, locale);
};

/** Words for each filter chip above the results, from the filters and the city's areas. */
export const useFilterLabel = (filters: SearchFilters, areas: readonly Area[] | undefined) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const usd = (amount: number) => formatMoneyShort({ amount, currency: 'USD' }, locale);
  const bounds = ({ min, max }: Bounds, format: (value: number) => string) => {
    if (min !== undefined && max !== undefined) {
      return t('search.between', { min: format(min), max: format(max) });
    }
    if (min !== undefined) return t('search.from', { value: format(min) });
    return t('search.upTo', { value: format(max ?? 0) });
  };
  const atLeast = (key: 'bedroomsChip' | 'bathroomsChip', count: number | undefined) =>
    t(`search.${key}`, { number: formatNumber(count ?? 0) });

  return (filter: ActiveFilter): string => {
    switch (filter.kind) {
      case 'q':
        return t('search.quoted', { text: isolate(filter.text) });
      case 'deal':
        return t(filter.deal === 'sale' ? 'deal.buy' : 'deal.rent');
      case 'payment':
        return t(filter.payment === 'cash' ? 'search.cash' : 'deal.installments');
      case 'rentPeriod':
        return t(filters.rentPeriod === 'yearly' ? 'search.yearly' : 'search.monthly');
      case 'type':
        return t(`types.${filter.type}`);
      case 'area':
        return areaName(filter.id, areas, locale) ?? t('search.area');
      case 'mapArea':
        return t('search.mapArea');
      case 'price':
        return bounds(filters.priceUsdCents ?? {}, usd);
      case 'downPayment':
        return t('search.downPaymentChip', { value: usd(filters.downPaymentMaxUsdCents ?? 0) });
      case 'monthly':
        return t('search.monthlyChip', { value: usd(filters.monthlyMaxUsdCents ?? 0) });
      case 'bedrooms':
        return atLeast('bedroomsChip', filters.bedroomsMin);
      case 'bathrooms':
        return atLeast('bathroomsChip', filters.bathroomsMin);
      case 'size':
        return bounds(filters.sizeM2 ?? {}, (value) => formatArea(value, locale));
      case 'furnished':
        return t(filters.furnished === true ? 'search.furnishedYes' : 'search.furnishedNo');
      case 'feature':
        return t(`search.feature.${filter.feature}`);
      case 'hasTour':
        return t('search.tourChip');
    }
  };
};
