/** Brand colors. Uses are listed in docs/DESIGN.md. */
const dark = {
  bg: '#0B0A10',
  bgRaised: '#120F1A',
  surface: '#17151F',
  surface2: '#221F2C',
  line: '#2A2733',
  lineStrong: '#3A3646',
  text: '#F2F0EA',
  text2: '#C9CAD1',
  text3: '#A9ABB3',
  text4: '#8E8A99',
  accent: '#A78BFA',
  onAccent: '#0B0A10',
  accentDeep: '#5B21B6',
  purple: '#6D28D9',
  purpleDark: '#3B1A8F',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.12)',
  warning: '#FBBF24',
  danger: '#F87171',
  scrim: 'rgba(11, 10, 16, 0.55)',
} as const;

export type ColorToken = keyof typeof dark;
export type Palette = Readonly<Record<ColorToken, string>>;

const light = {
  bg: '#F8F6F1',
  bgRaised: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#ECE8F1',
  line: '#DFDAE6',
  lineStrong: '#B9B1C6',
  text: '#15121D',
  text2: '#3B3747',
  text3: '#55505F',
  text4: '#625D6E',
  accent: '#6D28D9',
  onAccent: '#FFFFFF',
  accentDeep: '#DDD0FA',
  purple: '#6D28D9',
  purpleDark: '#3B1A8F',
  success: '#116932',
  successSoft: 'rgba(17, 105, 50, 0.1)',
  warning: '#8A4B00',
  danger: '#B42318',
  scrim: 'rgba(248, 246, 241, 0.7)',
} as const satisfies Palette;

export type Scheme = 'dark' | 'light';

export const palettes: Readonly<Record<Scheme, Palette>> = { dark, light };
