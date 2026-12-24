import { radius, space } from '@uplink/design-tokens';
import { Pressable, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText } from '@/ui';

export type SettingsRowItem = {
  readonly label: string;
  /** Shown at the end of the row, such as the app version. */
  readonly value?: string;
  /** Rows without one only show a value. */
  readonly onPress?: () => void;
  readonly testID?: string;
};

/** A card of rows, as in the phone's own settings. */
export const SettingsRows = ({ rows }: { readonly rows: readonly SettingsRowItem[] }) => {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {rows.map(({ label, value, onPress, testID }, index) => {
        const content = (
          <>
            <AppText variant="bodyStrong" style={styles.label}>
              {label}
            </AppText>
            {value !== undefined && (
              <AppText tone="text3" language="en">
                {value}
              </AppText>
            )}
          </>
        );
        const divided = [styles.row, index > 0 && styles.divided];
        return onPress === undefined ? (
          <View key={label} accessible style={divided}>
            {content}
          </View>
        ) : (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            {...(testID !== undefined && { testID })}
            style={({ pressed }) => [...divided, pressed && styles.pressed]}
          >
            {content}
          </Pressable>
        );
      })}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    overflow: 'hidden',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
    paddingVertical: space[3],
  },
  divided: { borderTopWidth: 1, borderTopColor: color.line },
  pressed: { backgroundColor: color.surface2 },
  label: { flex: 1 },
}));
