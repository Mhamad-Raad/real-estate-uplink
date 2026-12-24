import type { Deal, Payment, RentPeriod } from '@uplink/contracts';
import { formatMoneyShort } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/locale';
import { SegmentedControl } from '@/ui';
import { setDeal, setFilter, setPayment, setRentPeriod } from '../filters';
import { DOWN_PAYMENT_STEPS, MONTHLY_STEPS } from '../scales';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';

type DealChoice = Deal | 'any';

const PAYMENT_WORDS = {
  any: 'search.any',
  cash: 'search.cash',
  installments: 'deal.installments',
} as const;

/** A preset limit; tapping the chosen one again removes it. */
const LimitChips = ({
  label,
  steps,
  value,
  onChange,
}: {
  readonly label: string;
  readonly steps: readonly number[];
  readonly value: number | undefined;
  readonly onChange: (value: number | undefined) => void;
}) => {
  const locale = useLocale();
  return (
    <FilterSection title={label}>
      <ChoiceChips
        label={label}
        choices={steps.map((step) => ({
          value: step,
          label: formatMoneyShort({ amount: step, currency: 'USD' }, locale),
        }))}
        isSelected={(step) => step === value}
        onPress={(step) => {
          onChange(step === value ? undefined : step);
        }}
      />
    </FilterSection>
  );
};

/** Buy or rent first; payment and installment limits only for buying, the period only for rent. */
export const DealFilters = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  const deal: DealChoice = filters.deal ?? 'any';
  const payments: readonly (Payment | undefined)[] = [undefined, 'cash', 'installments'];
  const periods: readonly (RentPeriod | undefined)[] = [undefined, 'monthly', 'yearly'];
  return (
    <>
      <FilterSection title={t('search.deal')}>
        <SegmentedControl<DealChoice>
          label={t('search.deal')}
          options={[
            { value: 'any', label: t('search.any') },
            { value: 'sale', label: t('deal.buy') },
            { value: 'rent', label: t('deal.rent') },
          ]}
          value={deal}
          onChange={(next) => {
            onChange(setDeal(filters, next === 'any' ? undefined : next));
          }}
        />
      </FilterSection>
      {deal !== 'rent' && (
        <FilterSection title={t('search.payment')}>
          <ChoiceChips
            label={t('search.payment')}
            choices={payments.map((value) => ({
              value,
              label: t(PAYMENT_WORDS[value ?? 'any']),
            }))}
            isSelected={(value) => value === filters.payment}
            onPress={(value) => {
              onChange(setPayment(filters, value));
            }}
            testID="filter-payment"
          />
        </FilterSection>
      )}
      {filters.payment === 'installments' && (
        <>
          <LimitChips
            label={t('search.downPaymentMax')}
            steps={DOWN_PAYMENT_STEPS}
            value={filters.downPaymentMaxUsdCents}
            onChange={(value) => {
              onChange(setFilter(filters, 'downPaymentMaxUsdCents', value));
            }}
          />
          <LimitChips
            label={t('search.monthlyMax')}
            steps={MONTHLY_STEPS}
            value={filters.monthlyMaxUsdCents}
            onChange={(value) => {
              onChange(setFilter(filters, 'monthlyMaxUsdCents', value));
            }}
          />
        </>
      )}
      {deal === 'rent' && (
        <FilterSection title={t('search.rentPeriod')}>
          <ChoiceChips
            label={t('search.rentPeriod')}
            choices={periods.map((value) => ({
              value,
              label: t(value === undefined ? 'search.any' : `search.${value}`),
            }))}
            isSelected={(value) => value === filters.rentPeriod}
            onPress={(value) => {
              onChange(setRentPeriod(filters, value));
            }}
          />
        </FilterSection>
      )}
    </>
  );
};
