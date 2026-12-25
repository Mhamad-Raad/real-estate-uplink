import { space } from '@uplink/design-tokens';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/ui';
import { FieldGroup } from './field-group';

type ChoiceChipsProps<Value extends string> = {
  readonly label: string;
  readonly options: readonly { readonly value: Value; readonly label: string }[];
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  readonly error?: string | undefined;
  readonly testID?: string;
};

/** One choice out of a few, as a row of chips that wraps. */
export const ChoiceChips = <Value extends string>({
  label,
  options,
  value,
  onChange,
  error,
  testID,
}: ChoiceChipsProps<Value>) => (
  <FieldGroup label={label} error={error}>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          isActive={option.value === value}
          onPress={() => {
            onChange(option.value);
          }}
          {...(testID !== undefined && { testID: `${testID}-${option.value}` })}
        />
      ))}
    </View>
  </FieldGroup>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
