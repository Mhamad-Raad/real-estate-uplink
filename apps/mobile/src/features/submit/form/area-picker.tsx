import { useAreas } from '@uplink/api-client';
import { type Area, pickText } from '@uplink/contracts';
import { minTouchTarget, radius, screenPadding, space } from '@uplink/design-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/lib/locale';
import { useReduceMotion } from '@/lib/reduce-motion';
import { createStyles } from '@/lib/theme';
import { AppText, EmptyState, ErrorState, Icon, IconButton, Skeleton, TextField } from '@/ui';
import { matchingAreas } from '../area-search';
import { FieldGroup } from './field-group';

type AreaPickerProps = {
  readonly cityId: string;
  readonly areaId: string | null;
  readonly onChange: (areaId: string) => void;
  readonly error?: string | undefined;
};

const SKELETON_ROWS = [0, 1, 2, 3, 4];

/** The chosen area as a field; tapping it opens a searchable list of the city's areas. */
export const AreaPicker = ({ cityId, areaId, onChange, error }: AreaPickerProps) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const { data } = useAreas(cityId);
  const chosen = data?.find(({ id }) => id === areaId);
  const label = t('submit.fields.area');
  const shown = chosen ? pickText(chosen.name, locale) : t('submit.fields.areaChoose');
  return (
    <FieldGroup label={label} error={error}>
      <Pressable
        testID="submit-area"
        accessibilityRole="button"
        accessibilityLabel={error ? `${label}: ${shown}, ${error}` : `${label}: ${shown}`}
        onPress={() => {
          setIsOpen(true);
        }}
        style={({ pressed }) => [
          styles.field,
          error !== undefined && styles.invalid,
          pressed && styles.pressed,
        ]}
      >
        <AppText tone={chosen ? 'text' : 'text4'}>{shown}</AppText>
      </Pressable>
      <AreaList
        isOpen={isOpen}
        cityId={cityId}
        areaId={areaId}
        onClose={() => {
          setIsOpen(false);
        }}
        onPick={(id) => {
          onChange(id);
          setIsOpen(false);
        }}
      />
    </FieldGroup>
  );
};

type AreaListProps = {
  readonly isOpen: boolean;
  readonly cityId: string;
  readonly areaId: string | null;
  readonly onClose: () => void;
  readonly onPick: (areaId: string) => void;
};

const AreaList = ({ isOpen, cityId, areaId, onClose, onPick }: AreaListProps) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const isStill = useReduceMotion();
  const [query, setQuery] = useState('');
  const areas = useAreas(cityId);
  // iOS shows a page sheet below the status bar; Android draws the modal under it.
  const top = Platform.OS === 'ios' ? space[6] : insets.top + space[4];
  return (
    <Modal
      visible={isOpen}
      animationType={isStill ? 'fade' : 'slide'}
      presentationStyle="pageSheet"
      // Android draws the modal under the system bars, so the safe areas below apply as on iOS.
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.sheet, { paddingTop: top }]}>
        <View style={styles.header}>
          <AppText variant="title2" accessibilityRole="header" style={styles.title}>
            {t('submit.areaPicker.title')}
          </AppText>
          <IconButton icon="close" label={t('actions.close')} onPress={onClose} />
        </View>
        <TextField
          testID="area-search"
          label={t('submit.areaPicker.search')}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          autoCorrect={false}
        />
        {areas.isPending ? (
          <View
            accessible
            accessibilityLabel={t('states.loading')}
            accessibilityState={{ busy: true }}
            style={styles.skeletons}
          >
            {SKELETON_ROWS.map((row) => (
              <Skeleton key={row} height={minTouchTarget + space[2]} corner={radius.input} />
            ))}
          </View>
        ) : areas.data === undefined ? (
          <ErrorState onRetry={() => void areas.refetch()} />
        ) : (
          <FlatList
            accessibilityRole="radiogroup"
            accessibilityLabel={t('submit.fields.area')}
            data={matchingAreas(areas.data, query)}
            keyExtractor={({ id }) => id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + space[6], gap: space[2] }}
            renderItem={({ item }) => (
              <AreaRow area={item} isSelected={item.id === areaId} onPick={onPick} />
            )}
            ListEmptyComponent={
              <EmptyState
                title={t('submit.areaPicker.noMatchTitle')}
                body={t('submit.areaPicker.noMatchBody')}
              />
            }
          />
        )}
      </View>
    </Modal>
  );
};

type AreaRowProps = {
  readonly area: Area;
  readonly isSelected: boolean;
  readonly onPick: (areaId: string) => void;
};

const AreaRow = ({ area, isSelected, onPick }: AreaRowProps) => {
  const styles = useStyles();
  const locale = useLocale();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={() => {
        onPick(area.id);
      }}
      style={({ pressed }) => [
        styles.row,
        isSelected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <AppText
        variant={area.kind === 'city' ? 'bodyStrong' : 'body'}
        tone={isSelected ? 'onAccent' : 'text'}
        style={styles.title}
      >
        {pickText(area.name, locale)}
      </AppText>
      {isSelected && <Icon name="check" tone="onAccent" />}
    </Pressable>
  );
};

const useStyles = createStyles(({ color }) => ({
  field: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface2,
  },
  invalid: { borderColor: color.danger },
  pressed: { opacity: 0.7 },
  sheet: { flex: 1, gap: space[4], paddingHorizontal: screenPadding, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flex: 1 },
  skeletons: { gap: space[2] },
  row: {
    minHeight: minTouchTarget + space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    borderRadius: radius.input,
    backgroundColor: color.surface2,
  },
  selected: { backgroundColor: color.accent },
}));
