import { fontFamily, typography, type ColorToken, type TextVariant } from '@uplink/design-tokens';
import { directionOf, type Locale } from '@uplink/i18n';
import { Platform, Text, type TextProps } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { markRightToLeft } from './rtl-mark';

type AppTextProps = TextProps & {
  readonly variant?: TextVariant;
  readonly tone?: ColorToken;
  /** The language of this text, when it is not the language of the app. */
  readonly language?: Locale;
};

/** All text in the app. Picks the size and line height that suit the script of the language. */
export const AppText = ({
  variant = 'body',
  tone = 'text',
  language,
  style,
  children,
  ...props
}: AppTextProps) => {
  const { color } = useTheme();
  const appLanguage = useLocale();
  const script = directionOf(language ?? appLanguage) === 'rtl' ? 'arabic' : 'latin';
  const needsMark =
    Platform.OS === 'android' && typeof children === 'string' && directionOf(appLanguage) === 'rtl';
  const { family, size, lineHeight, weight, letterSpacing, uppercase } =
    typography[script][variant];
  return (
    <Text
      {...props}
      style={[
        {
          color: color[tone],
          fontFamily: fontFamily[family],
          fontSize: size,
          lineHeight,
          fontWeight: weight,
          letterSpacing,
          // Without this iOS guesses, and a line of only numbers can come out backwards.
          writingDirection: directionOf(appLanguage),
          textTransform: uppercase ? 'uppercase' : 'none',
        },
        style,
      ]}
    >
      {needsMark ? markRightToLeft(children) : children}
    </Text>
  );
};
