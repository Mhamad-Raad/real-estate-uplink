import { radius, space, type ColorToken } from '@uplink/design-tokens';
import type { Locale } from '@uplink/i18n';
import { Pressable, StyleSheet, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';
import { Icon, type IconName } from './icon';
import { LogoGridLoader } from './logo-grid-loader';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

const TEXT_TONE: Record<ButtonVariant, ColorToken> = {
  primary: 'onAccent',
  secondary: 'text',
  ghost: 'accent',
};

type ButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly icon?: IconName;
  readonly isLoading?: boolean;
  readonly isDisabled?: boolean;
  /** The language of the label, when it is not the language of the app. */
  readonly language?: Locale;
};

export const Button = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  isLoading = false,
  isDisabled = false,
  language,
}: ButtonProps) => {
  const styles = useStyles();
  const tone = TEXT_TONE[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled || isLoading, busy: isLoading }}
      disabled={isDisabled || isLoading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      {/* The words keep their place while loading, so the button does not change size. */}
      <View style={[styles.content, isLoading && styles.hidden]}>
        {icon && <Icon name={icon} tone={tone} />}
        <AppText
          variant="bodyStrong"
          tone={tone}
          {...(language !== undefined && { language })}
          style={styles.label}
        >
          {label}
        </AppText>
      </View>
      {isLoading && (
        <View style={styles.loader}>
          <LogoGridLoader size={24} delay={0} />
        </View>
      )}
    </Pressable>
  );
};

const useStyles = createStyles(({ color }) => ({
  button: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  primary: { backgroundColor: color.accent },
  secondary: { backgroundColor: color.surface2, borderColor: color.lineStrong },
  ghost: { backgroundColor: 'transparent' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  label: { flexShrink: 1, textAlign: 'center' },
  hidden: { opacity: 0 },
  loader: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
}));
