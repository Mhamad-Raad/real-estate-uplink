import { color, minTouchTarget, radius, space } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { Pressable, StyleSheet } from 'react-native';
import { haptics } from '@/lib/haptics';
import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type ChipProps = {
  readonly label: string;
  readonly isActive: boolean;
  readonly onPress: () => void;
  readonly icon?: IconName;
  /** The language of the label, when it is not the language of the app. */
  readonly language?: Locale;
};

export const Chip = ({ label, isActive, onPress, icon, language }: ChipProps) => {
  const tone = isActive ? 'onAccent' : 'text2';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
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

const styles = StyleSheet.create({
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
});
