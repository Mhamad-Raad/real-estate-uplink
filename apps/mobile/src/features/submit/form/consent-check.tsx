import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { Pressable, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { createStyles } from '@/lib/theme';
import { AppText, Icon } from '@/ui';

type ConsentCheckProps = {
  readonly label: string;
  readonly isChecked: boolean;
  readonly onChange: (isChecked: boolean) => void;
  readonly error?: string | undefined;
};

const BOX = 28;

/** The owner's agreement, as a box to tick. The whole row is the target. */
export const ConsentCheck = ({ label, isChecked, onChange, error }: ConsentCheckProps) => {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Pressable
        testID="submit-consent"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isChecked }}
        accessibilityLabel={error ? `${label}, ${error}` : label}
        onPress={() => {
          haptics.selection();
          onChange(!isChecked);
        }}
        style={({ pressed }) => [
          styles.row,
          error !== undefined && styles.invalid,
          pressed && styles.pressed,
        ]}
      >
        {isChecked ? <Icon name="check" size={BOX} tone="accent" /> : <View style={styles.box} />}
        <AppText style={styles.label}>{label}</AppText>
      </Pressable>
      {error !== undefined && (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  group: { gap: space[2] },
  row: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface2,
  },
  invalid: { borderColor: color.danger },
  pressed: { opacity: 0.7 },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: color.lineStrong,
  },
  label: { flex: 1 },
}));
