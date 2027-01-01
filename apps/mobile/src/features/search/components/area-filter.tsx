import { useAreas } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Skeleton, TextField } from '@/ui';
import { useLocale } from '@/lib/locale';
import { matchAreas } from '../area-match';
import { setFilter, toggleIn } from '../filters';
import { ChoiceChips } from './choice-chips';
import type { FilterProps } from './filter-props';
import { FilterSection } from './filter-section';
import { RemovableChip } from './removable-chip';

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
      {filters.bbox && (
        <View style={styles.mapArea}>
          <RemovableChip
            label={t('search.mapArea')}
            onRemove={() => {
              onChange(setFilter(filters, 'bbox', undefined));
            }}
            testID="filter-map-area"
          />
        </View>
      )}
      <TextField
        label={t('search.areaFind')}
        value={text}
        onChangeText={setText}
        returnKeyType="search"
        testID="filter-area-text"
      />
      {areas.isPending && <Skeleton height={44} />}
      {areas.isError && areas.data === undefined && (
        <Button
          variant="secondary"
          label={t('actions.retry')}
          onPress={() => {
            void areas.refetch();
          }}
        />
      )}
      {areas.data && shown.length === 0 && <AppText tone="text2">{t('search.areaNone')}</AppText>}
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

const styles = StyleSheet.create({ mapArea: { flexDirection: 'row' } });
