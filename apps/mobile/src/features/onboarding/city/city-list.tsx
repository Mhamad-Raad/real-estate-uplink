import { radius, space } from '@uplink/design-tokens';
import type { City } from '@uplink/contracts';
import { Pressable, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { useLocale } from '@/lib/locale';
import { createStyles } from '@/lib/theme';
import { AppText, Icon, Skeleton } from '@/ui';
import { cityName } from './city-name';

type CityListProps = {
  readonly cities: readonly City[];
  readonly selectedId: string | null;
  readonly isDisabled: boolean;
  readonly onChoose: (city: City) => void;
};

/** One large button per city we serve. */
export const CityList = ({ cities, selectedId, isDisabled, onChoose }: CityListProps) => {
  const styles = useStyles();
  const locale = useLocale();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {cities.map((city) => {
        const isSelected = city.id === selectedId;
        const { text, language } = cityName(city, locale);
        return (
          <Pressable
            key={city.id}
            testID={`city-${city.id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected, disabled: isDisabled }}
            accessibilityLanguage={language}
            disabled={isDisabled}
            onPress={() => {
              haptics.selection();
              onChoose(city);
            }}
            style={({ pressed }) => [
              styles.option,
              isSelected && styles.selected,
              (pressed || isDisabled) && styles.dimmed,
            ]}
          >
            <AppText variant="title2" language={language} tone={isSelected ? 'onAccent' : 'text'}>
              {text}
            </AppText>
            {isSelected && <Icon name="check" tone="onAccent" size={24} />}
          </Pressable>
        );
      })}
    </View>
  );
};

/** Two buttons' worth of space while the cities load. */
export const CityListSkeleton = () => {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      <Skeleton height={space[18]} corner={radius.card} />
      <Skeleton height={space[18]} corner={radius.card} />
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  list: { gap: space[3] },
  option: {
    minHeight: space[18],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingHorizontal: space[6],
    paddingVertical: space[4],
    borderRadius: radius.card,
    backgroundColor: color.surface2,
  },
  selected: { backgroundColor: color.accent },
  dimmed: { opacity: 0.7 },
}));
