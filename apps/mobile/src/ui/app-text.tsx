import { color, typography, type ColorToken, type TextVariant } from '@uplink/design-tokens';
import { directionOf } from '@uplink/i18n';
import { Text, type TextProps } from 'react-native';
import { useLocale } from '@/lib/locale';

type AppTextProps = TextProps & {
  readonly variant?: TextVariant;
  readonly tone?: ColorToken;
};

/** All text in the app. Picks the size and line height that suit the script of the language. */
export const AppText = ({ variant = 'body', tone = 'text', style, ...props }: AppTextProps) => {
  const script = directionOf(useLocale()) === 'rtl' ? 'arabic' : 'latin';
  const { size, lineHeight, weight, letterSpacing, uppercase } = typography[script][variant];
  return (
    <Text
      {...props}
      style={[
        {
          color: color[tone],
          fontSize: size,
          lineHeight,
          fontWeight: weight,
          letterSpacing,
          textTransform: uppercase ? 'uppercase' : 'none',
        },
        style,
      ]}
    />
  );
};
