import { formatMoneyShort } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/locale';
import { RangeSlider } from '@/ui';
import { setFilter } from '../filters';
import { priceScale, toBounds, toRange } from '../scales';
import type { FilterProps } from './filter-props';

/**
 * The price track; its scale follows the deal, and its top end means "and above". It shows once
 * the deal (and for rent the period) says which scale prices are on.
 */
export const PriceFilter = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const scale = priceScale(filters);
  if (scale === undefined) return null;
  const format = (amount: number) => {
    const text = formatMoneyShort({ amount, currency: 'USD' }, locale);
    return amount >= scale.max ? t('search.andAbove', { value: text }) : text;
  };
  return (
    <RangeSlider
      label={t(filters.deal === 'rent' ? 'search.priceRent' : 'search.price')}
      {...scale}
      value={toRange(filters.priceUsdCents, scale)}
      formatValue={format}
      onChange={(range) => {
        onChange(setFilter(filters, 'priceUsdCents', toBounds(range, scale)));
      }}
    />
  );
};
