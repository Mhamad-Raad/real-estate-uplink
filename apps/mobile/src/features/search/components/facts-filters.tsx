import { propertyTypeSchema } from '@uplink/contracts';
import { formatArea, formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/locale';
import { RangeSlider } from '@/ui';
import { setFilter, toggleIn } from '../filters';
import { ROOM_STEPS, SIZE_SCALE, toBounds, toRange } from '../scales';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';

type RoomKey = 'bedroomsMin' | 'bathroomsMin';

const RoomChips = ({ filters, onChange, field }: FilterProps & { readonly field: RoomKey }) => {
  const { t } = useTranslation();
  const label = t(field === 'bedroomsMin' ? 'search.bedrooms' : 'search.bathrooms');
  const choices = [
    { value: undefined, label: t('search.any') },
    ...ROOM_STEPS.map((count) => ({
      value: count,
      label: t('search.atLeast', { number: formatNumber(count) }),
    })),
  ];
  return (
    <FilterSection title={label}>
      <ChoiceChips
        label={label}
        choices={choices}
        isSelected={(value) => value === filters[field]}
        onPress={(value) => {
          onChange(setFilter(filters, field, value));
        }}
        testID={`filter-${field}`}
      />
    </FilterSection>
  );
};

/** Type, rooms, size and furniture: what the house is like. */
export const FactsFilters = ({ filters, onChange }: FilterProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const furnished: readonly (boolean | undefined)[] = [undefined, true, false];
  const furnishedWord = (value: boolean | undefined) => {
    if (value === undefined) return t('search.any');
    return t(value ? 'search.furnishedYes' : 'search.furnishedNo');
  };
  const formatSize = (value: number) => {
    const text = formatArea(value, locale);
    return value >= SIZE_SCALE.max ? t('search.andAbove', { value: text }) : text;
  };
  return (
    <>
      <FilterSection title={t('search.type')}>
        <ChoiceChips
          label={t('search.type')}
          choices={propertyTypeSchema.options.map((type) => ({
            value: type,
            label: t(`types.${type}`),
          }))}
          isSelected={(type) => filters.propertyTypes?.includes(type) ?? false}
          onPress={(type) => {
            onChange(setFilter(filters, 'propertyTypes', toggleIn(filters.propertyTypes, type)));
          }}
          testID="filter-type"
        />
      </FilterSection>
      <RoomChips filters={filters} onChange={onChange} field="bedroomsMin" />
      <RoomChips filters={filters} onChange={onChange} field="bathroomsMin" />
      <RangeSlider
        label={t('search.size')}
        {...SIZE_SCALE}
        value={toRange(filters.sizeM2, SIZE_SCALE)}
        formatValue={formatSize}
        onChange={(range) => {
          onChange(setFilter(filters, 'sizeM2', toBounds(range, SIZE_SCALE)));
        }}
      />
      <FilterSection title={t('search.furnished')}>
        <ChoiceChips
          label={t('search.furnished')}
          choices={furnished.map((value) => ({ value, label: furnishedWord(value) }))}
          isSelected={(value) => value === filters.furnished}
          onPress={(value) => {
            onChange(setFilter(filters, 'furnished', value));
          }}
        />
      </FilterSection>
    </>
  );
};
