import type { ColorToken } from '@uplink/design-tokens';
import type { StyleProp, TextStyle } from 'react-native';
import { AppText } from './app-text';
import { splitByScript } from './split-by-script';

type PriceTextProps = {
  readonly children: string;
  readonly tone?: ColorToken;
  readonly style?: StyleProp<TextStyle>;
};

/** Digits in the price font, and Kurdish or Arabic words in the font that has their letters. */
export const PriceText = ({ children, tone = 'accent', style }: PriceTextProps) => (
  <AppText variant="monoPrice" tone={tone} style={style}>
    {splitByScript(children).map(({ text, isArabic }, index) =>
      isArabic ? (
        <AppText key={index} variant="title3" language="ckb" tone={tone}>
          {text}
        </AppText>
      ) : (
        text
      ),
    )}
  </AppText>
);
