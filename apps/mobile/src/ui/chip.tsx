import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { Pressable } from 'react-native';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type ChipProps = {
  readonly label: string;
  readonly isActive: boolean;
  readonly onPress: () => void;
  readonly icon?: IconName;
  /** The language of the label, when it is not the language of the app. */
  readonly language?: Locale;
  readonly testID?: string;
};

export const Chip = ({ label, isActive, onPress, icon, language, testID }: ChipProps) => {
  const styles = useStyles();
  const tone = isActive ? 'onAccent' : 'text2';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      {...(testID !== undefined && { testID })}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.chip, isActive && styles.active, pressed && styles.pressed]}
    >
      {icon && <Icon name={icon} size={16} tone={tone} />}
      <AppText variant="caption" tone={tone} {...(language && { language })}>
        {label}
      </AppText>
    </Pressable>
  );
};

const useStyles = createStyles(({ color }) => ({
  chip: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.chip,
    backgroundColor: color.surface2,
  },
  active: { backgroundColor: color.accent },
  pressed: { opacity: 0.7 },
}));
