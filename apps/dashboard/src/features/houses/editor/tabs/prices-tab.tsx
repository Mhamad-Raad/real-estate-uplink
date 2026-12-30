'use client';

import {
  type Currency,
  currencySchema,
  type PriceTerms,
  presentPrice,
  rentPeriodSchema,
  type RentPeriod,
  staffPriceSchema,
  type StaffListing,
} from '@uplink/contracts';
import { formatMoney } from '@uplink/i18n';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ListingFormFrame } from '../form/editor-form';
import { SelectField, TextField } from '../form/fields';
import { type Reload, useListingForm } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { useUiLocale } from '@/lib/use-ui-locale';
import { type PricesValues, priceOf, pricesSlice } from './prices-values';

type Form = ReturnType<typeof useListingForm<PricesValues>>['form'];

const TERM_KINDS: readonly PriceTerms['kind'][] = ['cash', 'installments', 'rent'];

/** The price as customers will see it, worked out by the contracts, never on this screen. */
const Preview = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  const locale = useUiLocale();
  const values = useWatch({ control: form.control, name: 'price' });
  const parsed = staffPriceSchema.safeParse(priceOf(values));
  if (!parsed.success) return null;
  const shown = presentPrice(parsed.data);
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1 rounded-card border border-line bg-surface-2 p-4"
    >
      <p className="text-caption text-text-3">{t('dashboardHouses.prices.preview')}</p>
      <p className="text-title-2 text-accent">{formatMoney(shown.ours, locale)}</p>
      {shown.discount ? (
        <p className="text-body text-text-2">
          <s className="text-text-3">{formatMoney(shown.discount.official, locale)}</s>{' '}
          <span className="text-success">
            {t('dashboardHouses.prices.savings', {
              amount: formatMoney(shown.discount.savings, locale),
            })}
          </span>
        </p>
      ) : (
        <p className="text-caption text-text-3">{t('dashboardHouses.prices.noSavings')}</p>
      )}
    </div>
  );
};

const TermsFields = ({ form, unit }: { readonly form: Form; readonly unit: string }) => {
  const { t } = useTranslation();
  const kind = useWatch({ control: form.control, name: 'price.terms.kind' });
  const amountHint = t('dashboardHouses.prices.amountHint', { unit });
  const money = (
    name: 'downPayment' | 'monthlyPayment' | 'deposit',
    label: string,
    hint: string,
  ) => (
    <TextField<PricesValues>
      form={form}
      name={`price.terms.${name}`}
      label={label}
      hint={hint}
      inputMode="decimal"
      dir="ltr"
    />
  );
  switch (kind) {
    case 'cash':
      return null;
    case 'installments':
      return (
        <>
          {money('downPayment', t('dashboardHouses.prices.downPayment'), amountHint)}
          {money('monthlyPayment', t('dashboardHouses.prices.monthlyPayment'), amountHint)}
          <TextField<PricesValues>
            form={form}
            name="price.terms.months"
            label={t('dashboardHouses.prices.months')}
            inputMode="numeric"
            dir="ltr"
          />
        </>
      );
    case 'rent':
      return (
        <>
          <SelectField<PricesValues, RentPeriod>
            form={form}
            name="price.terms.period"
            label={t('dashboardHouses.prices.period')}
            placeholder={t('dashboardHouses.prices.period')}
            options={rentPeriodSchema.options.map((value) => ({
              value,
              label: t(`dashboardHouses.prices.periods.${value}`),
            }))}
          />
          {money(
            'deposit',
            t('dashboardHouses.prices.deposit'),
            `${amountHint} ${t('dashboardHouses.prices.depositHint')}`,
          )}
        </>
      );
  }
};

export const PricesTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
  const { t } = useTranslation();
  const state = useListingForm(listing, pricesSlice, onReload);
  return (
    <ListingFormFrame state={state} label={t('dashboardHouses.prices.heading')}>
      <PricesFields form={state.form} />
    </ListingFormFrame>
  );
};

/** Currency, both prices, how it is paid, and what customers will see. */
export const PricesFields = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  const currency: Currency = useWatch({ control: form.control, name: 'price.currency' });
  const unit = t(`dashboardHouses.prices.currencies.${currency}`);
  const amountHint = t('dashboardHouses.prices.amountHint', { unit });
  return (
    <>
      <FormSection title={t('dashboardHouses.prices.heading')}>
        <SelectField<PricesValues, Currency>
          form={form}
          name="price.currency"
          label={t('dashboardHouses.prices.currency')}
          placeholder={t('dashboardHouses.prices.currency')}
          options={currencySchema.options.map((value) => ({
            value,
            label: t(`dashboardHouses.prices.currencies.${value}`),
          }))}
        />
        <TextField<PricesValues>
          form={form}
          name="price.official"
          label={t('dashboardHouses.prices.official')}
          hint={amountHint}
          inputMode="decimal"
          dir="ltr"
        />
        <TextField<PricesValues>
          form={form}
          name="price.ours"
          label={t('dashboardHouses.prices.ours')}
          hint={`${amountHint} ${t('dashboardHouses.prices.oursHint')}`}
          inputMode="decimal"
          dir="ltr"
        />
      </FormSection>
      <FormSection title={t('dashboardHouses.prices.terms')}>
        <SelectField<PricesValues, PriceTerms['kind']>
          form={form}
          name="price.terms.kind"
          label={t('dashboardHouses.prices.terms')}
          placeholder={t('dashboardHouses.prices.terms')}
          options={TERM_KINDS.map((value) => ({
            value,
            label: t(`dashboardHouses.prices.kinds.${value}`),
          }))}
        />
        <TermsFields form={form} unit={unit} />
      </FormSection>
      <Preview form={form} />
    </>
  );
};
