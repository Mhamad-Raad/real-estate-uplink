export const fontFamily = {
  latin: 'Space Grotesk',
  arabic: 'Vazirmatn',
  mono: 'JetBrains Mono',
} as const;

export type FontFamily = keyof typeof fontFamily;
export type FontWeight = 400 | 500 | 600 | 700;

export type TextStyle = {
  readonly family: FontFamily;
  readonly size: number;
  readonly lineHeight: number;
  readonly weight: FontWeight;
  readonly letterSpacing: number;
  readonly uppercase: boolean;
};

const style = (
  family: FontFamily,
  size: number,
  lineHeight: number,
  weight: FontWeight,
  extra: Partial<Pick<TextStyle, 'letterSpacing' | 'uppercase'>> = {},
): TextStyle => ({
  family,
  size,
  lineHeight,
  weight,
  letterSpacing: 0,
  uppercase: false,
  ...extra,
});

const latin = {
  display: style('latin', 34, 38, 700, { letterSpacing: -1.02 }),
  title1: style('latin', 28, 32, 700, { letterSpacing: -0.56 }),
  title2: style('latin', 22, 26, 700),
  title3: style('latin', 18, 24, 600),
  body: style('latin', 16, 24, 400),
  bodyStrong: style('latin', 16, 24, 600),
  caption: style('latin', 13, 18, 500),
  monoPrice: style('mono', 20, 24, 500),
  monoLabel: style('mono', 11, 14, 500, { letterSpacing: 2, uppercase: true }),
} as const;

export type TextVariant = keyof typeof latin;

/** Arabic script needs taller lines, and letter spacing would break its joined letters. */
const arabic = {
  display: style('arabic', 32, 44, 700),
  title1: style('arabic', 26, 38, 700),
  title2: style('arabic', 21, 32, 700),
  title3: style('arabic', 17, 28, 600),
  body: style('arabic', 16, 28, 400),
  bodyStrong: style('arabic', 16, 28, 600),
  caption: style('arabic', 13, 22, 500),
  monoPrice: latin.monoPrice,
  monoLabel: style('arabic', 12, 18, 600),
} as const satisfies Record<TextVariant, TextStyle>;

export type Script = 'latin' | 'arabic';

export const typography: Record<Script, Record<TextVariant, TextStyle>> = { latin, arabic };
