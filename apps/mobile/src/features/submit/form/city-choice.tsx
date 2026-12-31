import { useAppConfig } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { minTouchTarget, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { ErrorState, Skeleton } from '@/ui';
import { ChoiceChips } from './choice-chips';

type CityChoiceProps = {
  readonly cityId: string | null;
  readonly onChange: (cityId: string) => void;
  readonly error?: string | undefined;
};

/** The cities we serve, from the app config, as chips. */
export const CityChoice = ({ cityId, onChange, error }: CityChoiceProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const config = useAppConfig();
  if (config.isPending) {
    return (
      <View accessible style={styles.skeletons} accessibilityLabel={t('states.loading')}>
        <Skeleton width={112} height={minTouchTarget} />
        <Skeleton width={112} height={minTouchTarget} />
      </View>
    );
  }
  // Cities already known stay when a refresh fails.
  if (config.data === undefined) return <ErrorState onRetry={() => void config.refetch()} />;
  return (
    <ChoiceChips
      testID="submit-city"
      label={t('cities.label')}
      options={config.data.cities.map(({ id, name }) => ({
        value: id,
        label: pickText(name, locale),
      }))}
      value={cityId}
      onChange={onChange}
      error={error}
    />
  );
};

const styles = StyleSheet.create({ skeletons: { flexDirection: 'row', gap: space[2] } });
