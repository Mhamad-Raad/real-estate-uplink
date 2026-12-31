import { duration, minTouchTarget, space } from '@uplink/design-tokens';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme } from '@/lib/theme';
import { AppText } from './app-text';
import { Glass } from './glass';
import { IconButton } from './icon-button';

const RAISE_OVER_PHOTO = 120;
/** Without blur, text passing under a see-through bar would mix with the title. */
const LEVEL = Platform.OS === 'android' ? 'sheet' : 'bar';

type TopBarProps = {
  readonly title: string;
  readonly scrollY: SharedValue<number>;
  readonly onBack: () => void;
  readonly actions?: ReactNode;
  /** How far the page scrolls before the bar turns solid. Less when a title starts right below it. */
  readonly raiseAfter?: number;
};

/** Fades from the scrim to nothing under the clock, which has no glass of its own over the photo. */
const StatusBarShade = ({ height }: { readonly height: number }) => {
  const { color } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.shade,
        {
          height,
          experimental_backgroundImage: `linear-gradient(to bottom, ${color.scrim} 60%, transparent)`,
        },
      ]}
    />
  );
};

/** Clear over a photo. Turns to glass and shows its title once the page has scrolled. */
export const TopBar = ({
  title,
  scrollY,
  onBack,
  actions,
  raiseAfter = RAISE_OVER_PHOTO,
}: TopBarProps) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [isRaised, setIsRaised] = useState(false);
  useAnimatedReaction(
    () => scrollY.get() > raiseAfter,
    (isPast, wasPast) => {
      if (isPast !== wasPast) scheduleOnRN(setIsRaised, isPast);
    },
  );
  return (
    <Glass level={LEVEL} hasText isVisible={isRaised} style={styles.bar}>
      {!isRaised && <StatusBarShade height={insets.top + space[3]} />}
      <View style={[styles.row, { marginTop: insets.top }]}>
        <IconButton
          icon="back"
          label={t('actions.back')}
          onPress={onBack}
          testID="top-bar-back"
          surface={isRaised ? 'none' : 'glass'}
        />
        <View style={styles.title}>
          {isRaised && (
            <Animated.View
              entering={FadeIn.duration(duration.fast)}
              exiting={FadeOut.duration(duration.fast)}
            >
              <AppText variant="title3" numberOfLines={1} accessibilityRole="header">
                {title}
              </AppText>
            </Animated.View>
          )}
        </View>
        {actions}
      </View>
    </Glass>
  );
};

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, start: 0, end: 0 },
  shade: { position: 'absolute', top: 0, start: 0, end: 0 },
  row: {
    minHeight: minTouchTarget + space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
  },
  title: { flex: 1 },
});
