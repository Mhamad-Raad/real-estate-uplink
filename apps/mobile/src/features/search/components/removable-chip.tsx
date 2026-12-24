import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText, Icon } from '@/ui';

type RemovableChipProps = {
  readonly label: string;
  readonly onRemove: () => void;
  readonly testID?: string;
};

/** An active filter above the results; tapping it takes the filter away. */
export const RemovableChip = ({ label, onRemove, testID }: RemovableChipProps) => {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('search.remove', { filter: label })}
      onPress={() => {
        haptics.selection();
        onRemove();
      }}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      {...(testID !== undefined && { testID })}
    >
      <AppText variant="caption" tone="onAccent" numberOfLines={1} style={styles.label}>
        {label}
      </AppText>
      <Icon name="close" size={14} tone="onAccent" />
    </Pressable>
  );
};

const useStyles = createStyles(({ color }) => ({
  chip: {
    minHeight: minTouchTarget,
    maxWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.chip,
    backgroundColor: color.accent,
  },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
}));
