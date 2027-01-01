import { useAppConfig } from '@uplink/api-client';
import { space } from '@uplink/design-tokens';
import type { City } from '@uplink/contracts';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText, Button, ErrorState } from '@/ui';
import { useCityId } from '../first-launch';
import { CityList, CityListSkeleton } from './city-list';
import { type LocateState, useLocateCity } from './use-locate-city';

const PROBLEM = {
  denied: 'cityPicker.denied',
  notServed: 'cityPicker.notServed',
  unavailable: 'cityPicker.unavailable',
} as const satisfies Record<Exclude<LocateState, 'idle' | 'locating'>, string>;

type CityChoiceProps = { readonly onChosen: (city: City) => void };

/** Why we ask, "Use my location", then the cities to pick by hand. */
export const CityChoice = ({ onChosen }: CityChoiceProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const config = useAppConfig();
  const cities = config.data?.cities ?? [];
  const selectedId = useCityId();
  const { state, locate } = useLocateCity(cities, onChosen);
  const isLocating = state === 'locating';
  const problem = state === 'idle' || state === 'locating' ? null : PROBLEM[state];
  // The answer appears below the button, where a screen reader is not looking.
  useEffect(() => {
    if (problem !== null) AccessibilityInfo.announceForAccessibility(t(problem));
  }, [problem, t]);
  return (
    <View style={styles.choice}>
      <AppText tone="text2">{t('cityPicker.reason')}</AppText>
      <Button
        label={isLocating ? t('cityPicker.locating') : t('cityPicker.useLocation')}
        icon="location"
        isLoading={isLocating}
        isDisabled={config.data === undefined}
        onPress={() => void locate()}
      />
      {problem !== null && (
        <AppText testID="city-locate-problem" tone="text2">
          {t(problem)}
        </AppText>
      )}
      <AppText variant="caption" tone="text2" accessibilityRole="header">
        {t('cityPicker.orPick')}
      </AppText>
      {config.isPending && <CityListSkeleton />}
      {config.isError && config.data === undefined && (
        <ErrorState
          onRetry={() => {
            void config.refetch();
          }}
        />
      )}
      {config.data && (
        <CityList
          cities={config.data.cities}
          selectedId={selectedId}
          isDisabled={isLocating}
          onChoose={onChosen}
        />
      )}
    </View>
  );
};

const useStyles = createStyles(() => ({ choice: { gap: space[5] } }));
