'use client';

import {
  dealSchema,
  listingStatusSchema,
  propertyTypeSchema,
  SEARCH_TEXT_LENGTH,
  type Locale,
  type StaffArea,
} from '@uplink/contracts';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Input, Select } from '@/ui';
import { cityOptions, neighbourhoodOptions } from './area-options';
import { isFiltered, searchText } from './table-query';
import type { TableQueryControls } from './use-table-query';

/** Typing waits this long before it searches, so every key press is not a request. */
const SEARCH_DELAY_MS = 300;
const ALL = 'all';

type Option<Value extends string> = { readonly value: Value; readonly label: string };

type FilterSelectProps<Value extends string> = {
  readonly label: string;
  readonly options: readonly Option<Value>[];
  readonly value: Value | undefined;
  readonly onChange: (value: Value | undefined) => void;
  readonly hint?: string;
};

/** A filter with "All" first, which removes it. */
const FilterSelect = <Value extends string>({
  label,
  options,
  value,
  onChange,
  hint,
}: FilterSelectProps<Value>) => {
  const { t } = useTranslation();
  const all: Option<typeof ALL> = { value: ALL, label: t('dashboardHousesTable.filters.all') };
  return (
    <Field label={label} {...(hint !== undefined && { hint })}>
      {(control) => (
        <Select<Value | typeof ALL>
          {...control}
          options={[all, ...options]}
          placeholder={all.label}
          value={value ?? ALL}
          onValueChange={(next) => {
            onChange(next === ALL ? undefined : options.find((o) => o.value === next)?.value);
          }}
        />
      )}
    </Field>
  );
};

const SearchBox = ({
  initial,
  onSearch,
  text,
  onTextChange,
}: {
  readonly initial: string | undefined;
  readonly onSearch: (q: string | undefined) => void;
  readonly text: string;
  readonly onTextChange: (text: string) => void;
}) => {
  const { t } = useTranslation();
  useEffect(() => {
    const q = searchText(text);
    if (q === initial) return undefined;
    const timer = setTimeout(() => {
      onSearch(q);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text, initial, onSearch]);
  return (
    <Field label={t('dashboardHousesTable.search.label')}>
      {(control) => (
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-text-3"
          />
          <Input
            {...control}
            type="search"
            value={text}
            maxLength={SEARCH_TEXT_LENGTH}
            placeholder={t('dashboardHousesTable.search.placeholder')}
            onChange={(event) => {
              onTextChange(event.target.value);
            }}
            className="ps-9"
          />
        </div>
      )}
    </Field>
  );
};

type TableFiltersProps = {
  readonly controls: TableQueryControls;
  readonly areas: readonly StaffArea[];
  readonly locale: Locale;
};

/** Search and the five filters above the table. Every change lands in the URL. */
export const TableFilters = ({ controls, areas, locale }: TableFiltersProps) => {
  const { t } = useTranslation();
  const { query, setFilter, setSearch, clear } = controls;
  const [text, setText] = useState(query.q ?? '');
  // Clearing elsewhere (the empty state) empties the box too; typing never gets overwritten.
  const [shownQ, setShownQ] = useState(query.q);
  if (shownQ !== query.q) {
    setShownQ(query.q);
    if (query.q === undefined) setText('');
  }
  const neighbourhoods = neighbourhoodOptions(areas, query.cityId, locale);
  return (
    <section
      aria-label={t('dashboardHousesTable.filters.label')}
      className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
    >
      <div className="sm:col-span-2">
        <SearchBox initial={query.q} onSearch={setSearch} text={text} onTextChange={setText} />
      </div>
      <FilterSelect
        label={t('dashboardHousesTable.filters.status')}
        options={listingStatusSchema.options.map((value) => ({
          value,
          label: t(`dashboardHouses.status.${value}`),
        }))}
        value={query.status}
        onChange={(value) => {
          setFilter('status', value);
        }}
      />
      <FilterSelect
        label={t('dashboardHousesTable.filters.deal')}
        options={dealSchema.options.map((value) => ({
          value,
          label: t(`dashboardHousesTable.deal.${value}`),
        }))}
        value={query.deal}
        onChange={(value) => {
          setFilter('deal', value);
        }}
      />
      <FilterSelect
        label={t('dashboardHousesTable.filters.type')}
        options={propertyTypeSchema.options.map((value) => ({ value, label: t(`types.${value}`) }))}
        value={query.propertyType}
        onChange={(value) => {
          setFilter('propertyType', value);
        }}
      />
      <FilterSelect
        label={t('dashboardHousesTable.filters.city')}
        options={cityOptions(areas, locale)}
        value={query.cityId}
        onChange={(value) => {
          setFilter('cityId', value);
        }}
      />
      <FilterSelect
        label={t('dashboardHousesTable.filters.area')}
        options={neighbourhoods}
        value={query.areaId}
        onChange={(value) => {
          setFilter('areaId', value);
        }}
        {...(query.cityId === undefined && {
          hint: t('dashboardHousesTable.filters.areaNeedsCity'),
        })}
      />
      {isFiltered(query) && (
        <div className="flex items-end sm:col-span-2 lg:col-span-4 xl:col-span-7">
          <Button variant="ghost" size="sm" onClick={clear}>
            {t('dashboardHousesTable.filters.clear')}
          </Button>
        </div>
      )}
    </section>
  );
};
