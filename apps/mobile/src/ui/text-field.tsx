import { fontFamily, radius, space, typography } from '@uplink/design-tokens';
import { directionOf } from '@uplink/i18n';
import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { useLocale } from '@/lib/locale';
import { createStyles, useTheme } from '@/lib/theme';
import { AppText } from './app-text';

export type TextFieldProps = Omit<
  TextInputProps,
  'style' | 'accessibilityLabel' | 'placeholderTextColor'
> & {
  readonly label: string;
  readonly error?: string | undefined;
  /** For values that always read left to right, such as phone numbers. */
  readonly isLeftToRight?: boolean;
};

export const TextField = ({
  label,
  error,
  isLeftToRight = false,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) => {
  const styles = useStyles();
  const { color } = useTheme();
  const isRightToLeft = directionOf(useLocale()) === 'rtl';
  const [isFocused, setIsFocused] = useState(false);
  const { family, size } = typography[isRightToLeft ? 'arabic' : 'latin'].body;
  return (
    <View style={styles.field}>
      <AppText variant="caption" tone="text3">
        {label}
      </AppText>
      <TextInput
        {...props}
        accessibilityLabel={error ? `${label}, ${error}` : label}
        placeholderTextColor={color.text4}
        selectionColor={color.accent}
        onFocus={(event) => {
          setIsFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          { fontFamily: fontFamily[family], fontSize: size },
          { writingDirection: isRightToLeft && !isLeftToRight ? 'rtl' : 'ltr' },
          props.multiline && styles.multiline,
          isFocused && styles.focused,
          error !== undefined && styles.invalid,
        ]}
      />
      {error !== undefined && (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  field: { gap: space[2] },
  input: {
    minHeight: 52,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface2,
    color: color.text,
  },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  focused: { borderColor: color.accent },
  invalid: { borderColor: color.danger },
}));
