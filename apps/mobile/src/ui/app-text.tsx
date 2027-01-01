import { fontFamily, typography, type ColorToken, type TextVariant } from '@uplink/design-tokens';
import { directionOf, type Locale } from '@uplink/i18n';
import { Platform, Text, type TextProps } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';
import { allowBreakAfterHyphen, markRightToLeft } from './android-text';

type AppTextProps = TextProps & {
  readonly variant?: TextVariant;
  readonly tone?: ColorToken;
  /** The language of this text, when it is not the language of the app. */
  readonly language?: Locale;
};

/** What Android's own line layout gets wrong is fixed in the words themselves. */
const forAndroid = (text: string, language: Locale) => {
  const breakable = allowBreakAfterHyphen(text);
  return directionOf(language) === 'rtl' ? markRightToLeft(breakable) : breakable;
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
      {Platform.OS === 'android' && typeof children === 'string'
        ? forAndroid(children, appLanguage)
        : children}
    </Text>
  );
};
