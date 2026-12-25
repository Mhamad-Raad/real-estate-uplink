import { useAreas } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Skeleton, TextField } from '@/ui';
import { useLocale } from '@/lib/locale';
import { matchAreas } from '../area-match';
import { setFilter, toggleIn } from '../filters';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';

type AreaFilterProps = FilterProps & { readonly cityId: string };

export const AreaFilter = ({ cityId, filters, onChange }: AreaFilterProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const areas = useAreas(cityId);
  const [text, setText] = useState('');
  const picked = filters.areaIds;
  const shown = useMemo(
    () => matchAreas(areas.data ?? [], text, picked),
    [areas.data, text, picked],
  );
  return (
    <FilterSection title={t('search.area')}>
      <TextField
        label={t('search.areaFind')}
        value={text}
        onChangeText={setText}
        returnKeyType="search"
        testID="filter-area-text"
      />
      {areas.isPending && <Skeleton height={44} />}
      {areas.isError && (
        <Button
          variant="secondary"
          label={t('actions.retry')}
          onPress={() => {
            void areas.refetch();
          }}
        />
      )}
      {areas.isSuccess && shown.length === 0 && (
        <AppText tone="text3">{t('search.areaNone')}</AppText>
      )}
      <ChoiceChips
        label={t('search.area')}
        choices={shown.map((area) => ({ value: area.id, label: pickText(area.name, locale) }))}
        isSelected={(id) => picked?.includes(id) ?? false}
        onPress={(id) => {
          onChange(setFilter(filters, 'areaIds', toggleIn(filters.areaIds, id)));
        }}
        testID="filter-area"
      />
    </FilterSection>
  );
};
