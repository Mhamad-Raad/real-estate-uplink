'use client';

import {
  type Deal,
  type ListingSort,
  listingSortSchema,
  propertyTypeSchema,
  type SavedFilter,
  UNITS_PER_WHOLE,
} from '@uplink/contracts';
import { toLatinDigits } from '@uplink/i18n';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, Field, Input, Select } from '@/ui';
import { withFilter } from './section-draft';

type FilterFieldsProps = {
  readonly filter: SavedFilter;
  readonly onChange: (filter: SavedFilter) => void;
};

const ANY = 'any';
const CENTS = UNITS_PER_WHOLE.USD;
/** The conditions this form edits; any other a search has is kept as it is. */
const EDITED = new Set([
  'deal',
  'propertyTypes',
  'bedroomsMin',
  'priceUsdCents',
  'hasTour',
  'sort',
]);

/** A whole number typed in any digits, or undefined when the field is empty or not a number. */
export const wholeNumber = (typed: string): number | undefined => {
  const digits = toLatinDigits(typed).replace(/[\s,]/g, '');
  return /^\d{1,13}$/.test(digits) ? Number(digits) : undefined;
};

const NumberField = ({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: number | undefined;
  readonly onChange: (value: number | undefined) => void;
}) => (
  <Field label={label}>
    {(control) => (
      <Input
        {...control}
        dir="ltr"
        inputMode="numeric"
        value={value === undefined ? '' : String(value)}
        onChange={(event) => {
          const digits = toLatinDigits(event.target.value).replace(/\D/g, '').slice(0, 13);
          onChange(digits === '' ? undefined : wholeNumber(digits));
        }}
      />
    )}
  </Field>
);

const DealAndSort = ({ filter, onChange }: FilterFieldsProps) => {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('dashboardHomeSections.filter')}>
        {(control) => (
          <Select<Deal | typeof ANY>
            {...control}
            placeholder={t('dashboardHomeSections.anyDeal')}
            value={filter.deal ?? ANY}
            options={[
              { value: ANY, label: t('dashboardHomeSections.anyDeal') },
              { value: 'sale', label: t('dashboardHomeSections.sale') },
              { value: 'rent', label: t('dashboardHomeSections.rent') },
            ]}
            onValueChange={(deal) => {
              onChange(withFilter(filter, 'deal', deal === ANY ? undefined : deal));
            }}
          />
        )}
      </Field>
      <Field label={t('dashboardHomeSections.sort')}>
        {(control) => (
          <Select<ListingSort>
            {...control}
            placeholder={t(`dashboardHomeSections.sorts.${filter.sort}`)}
            value={filter.sort}
            options={listingSortSchema.options.map((sort) => ({
              value: sort,
              label: t(`dashboardHomeSections.sorts.${sort}`),
            }))}
            onValueChange={(sort) => {
              onChange(withFilter(filter, 'sort', sort));
            }}
          />
        )}
      </Field>
    </div>
  );
};

const Types = ({ filter, onChange }: FilterFieldsProps) => {
  const { t } = useTranslation();
  const legendId = useId();
  const chosen = filter.propertyTypes ?? [];
  return (
    <fieldset aria-labelledby={legendId} className="flex flex-col gap-1">
      <legend id={legendId} className="text-caption text-text-2">
        {t('dashboardHomeSections.propertyTypes')}
      </legend>
      <div className="flex flex-wrap gap-x-6">
        {propertyTypeSchema.options.map((type) => (
          <Checkbox
            key={type}
            label={t(`types.${type}`)}
            checked={chosen.includes(type)}
            onCheckedChange={(checked) => {
              const next = checked ? [...chosen, type] : chosen.filter((item) => item !== type);
              onChange(withFilter(filter, 'propertyTypes', next.length === 0 ? undefined : next));
            }}
          />
        ))}
      </div>
    </fieldset>
  );
};

const toDollars = (cents: number | undefined) => (cents === undefined ? undefined : cents / CENTS);
const toCents = (dollars: number | undefined) =>
  dollars === undefined ? undefined : dollars * CENTS;

const Price = ({ filter, onChange }: FilterFieldsProps) => {
  const { t } = useTranslation();
  const range = filter.priceUsdCents ?? {};
  const set = (key: 'min' | 'max', dollars: number | undefined) => {
    const next = { ...range, [key]: toCents(dollars) };
    const isEmpty = next.min === undefined && next.max === undefined;
    onChange(withFilter(filter, 'priceUsdCents', isEmpty ? undefined : next));
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <NumberField
        label={t('dashboardHomeSections.priceMin')}
        value={toDollars(range.min)}
        onChange={(value) => {
          set('min', value);
        }}
      />
      <NumberField
        label={t('dashboardHomeSections.priceMax')}
        value={toDollars(range.max)}
        onChange={(value) => {
          set('max', value);
        }}
      />
    </div>
  );
};

/** The conditions of a saved search, in the shape the app's own filters use. */
export const FilterFields = ({ filter, onChange }: FilterFieldsProps) => {
  const { t } = useTranslation();
  const hasOthers = Object.entries(filter).some(
    ([key, value]) => value !== undefined && !EDITED.has(key),
  );
  return (
    <div className="flex flex-col gap-4">
      <DealAndSort filter={filter} onChange={onChange} />
      <Types filter={filter} onChange={onChange} />
      <Price filter={filter} onChange={onChange} />
      <NumberField
        label={t('dashboardHomeSections.bedroomsMin')}
        value={filter.bedroomsMin}
        onChange={(value) => {
          onChange(withFilter(filter, 'bedroomsMin', value));
        }}
      />
      <Checkbox
        label={t('dashboardHomeSections.hasTour')}
        checked={filter.hasTour === true}
        onCheckedChange={(checked) => {
          onChange(withFilter(filter, 'hasTour', checked ? true : undefined));
        }}
      />
      {hasOthers && (
        <p className="text-caption text-text-3">{t('dashboardHomeSections.otherConditions')}</p>
      )}
    </div>
  );
};
