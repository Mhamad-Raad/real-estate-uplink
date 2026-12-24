'use client';

import {
  type HomeSectionLayout,
  homeSectionLayoutSchema,
  type HomeSectionType,
  homeSectionTypeSchema,
  type HomeSectionWrite,
  MAX_SECTION_ITEMS,
} from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useCities } from '@/lib/use-cities';
import { Field, Select } from '@/ui';
import { wholeNumber } from './filter-fields';
import { withType } from './section-draft';

const EVERY_CITY = 'every';
const MAX_ITEMS_CHOICES = [4, 6, 8, 10, 12, 15, 20, 25, MAX_SECTION_ITEMS] as const;

type SectionFieldsProps = {
  readonly draft: HomeSectionWrite;
  readonly onChange: (draft: HomeSectionWrite) => void;
};

/** What a section shows, how, where, and how many. */
export const SectionFields = ({ draft, onChange }: SectionFieldsProps) => {
  const { t } = useTranslation();
  const cities = useCities({ shown: draft.cityId });
  const maxChoices: readonly number[] = MAX_ITEMS_CHOICES.some((count) => count === draft.maxItems)
    ? MAX_ITEMS_CHOICES
    : [...MAX_ITEMS_CHOICES, draft.maxItems].toSorted((a, b) => a - b);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('dashboardHomeSections.type')}>
        {(control) => (
          <Select<HomeSectionType>
            {...control}
            placeholder={t(`dashboardHomeSections.types.${draft.type}`)}
            value={draft.type}
            options={homeSectionTypeSchema.options.map((type) => ({
              value: type,
              label: t(`dashboardHomeSections.types.${type}`),
            }))}
            onValueChange={(type) => {
              onChange(withType(draft, type));
            }}
          />
        )}
      </Field>
      <Field label={t('dashboardHomeSections.layout')}>
        {(control) => (
          <Select<HomeSectionLayout>
            {...control}
            placeholder={t(`dashboardHomeSections.layouts.${draft.layout}`)}
            value={draft.layout}
            options={homeSectionLayoutSchema.options.map((layout) => ({
              value: layout,
              label: t(`dashboardHomeSections.layouts.${layout}`),
            }))}
            onValueChange={(layout) => {
              onChange({ ...draft, layout });
            }}
          />
        )}
      </Field>
      <Field label={t('dashboardHomeSections.city')}>
        {(control) => (
          <Select
            {...control}
            placeholder={t('dashboardHomeSections.everyCity')}
            value={draft.cityId ?? EVERY_CITY}
            options={[
              { value: EVERY_CITY, label: t('dashboardHomeSections.everyCity') },
              ...cities.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            onValueChange={(cityId) => {
              onChange({ ...draft, cityId: cityId === EVERY_CITY ? null : cityId });
            }}
          />
        )}
      </Field>
      <Field label={t('dashboardHomeSections.maxItems')}>
        {(control) => (
          <Select
            {...control}
            placeholder={formatNumber(draft.maxItems)}
            value={String(draft.maxItems)}
            options={maxChoices.map((count) => ({
              value: String(count),
              label: formatNumber(count),
            }))}
            onValueChange={(value) => {
              const maxItems = wholeNumber(value);
              if (maxItems !== undefined) onChange({ ...draft, maxItems });
            }}
          />
        )}
      </Field>
    </div>
  );
};
