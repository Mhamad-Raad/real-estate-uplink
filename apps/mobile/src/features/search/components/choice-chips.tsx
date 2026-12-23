import { space } from '@uplink/design-tokens';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/ui';

export type Choice<Value> = { readonly value: Value; readonly label: string };

type ChoiceChipsProps<Value> = {
  readonly label: string;
  readonly choices: readonly Choice<Value>[];
  readonly isSelected: (value: Value) => boolean;
  readonly onPress: (value: Value) => void;
  readonly testID?: string;
};

/** A wrapping row of chips: one choice or several, as the caller decides. */
export const ChoiceChips = <Value,>({
  label,
  choices,
  isSelected,
  onPress,
  testID,
}: ChoiceChipsProps<Value>) => (
  <View accessibilityLabel={label} style={styles.row}>
    {choices.map((choice, index) => (
      <Chip
        key={`${String(index)}-${String(choice.value)}`}
        label={choice.label}
        isActive={isSelected(choice.value)}
        onPress={() => {
          onPress(choice.value);
        }}
        {...(testID !== undefined && { testID: `${testID}-${String(index)}` })}
      />
    ))}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
