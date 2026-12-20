/** Brand colors. Uses are listed in docs/DESIGN.md. */
export const color = {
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

export type ColorToken = keyof typeof color;
