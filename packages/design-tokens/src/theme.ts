import { palettes, type Palette, type Scheme } from './color.ts';
import { glass, solidGlass, type GlassLevel, type GlassToken } from './glass.ts';

export type Theme = {
  readonly scheme: Scheme;
  readonly color: Palette;
  readonly glass: Readonly<Record<GlassLevel, GlassToken>>;
  readonly solidGlass: { readonly tint: string; readonly border: string };
  /** Soft glow behind featured cards, the only elevation on the app background. */
  readonly featuredGlow: { readonly color: string; readonly blur: number };
};

const GLOW_BLUR = 40;

const createTheme = (scheme: Scheme, glow: string): Theme => ({
  scheme,
  color: palettes[scheme],
  glass: glass[scheme],
  solidGlass: solidGlass[scheme],
  featuredGlow: { color: glow, blur: GLOW_BLUR },
});

/** Everything that changes between dark and light. */
export const themes: Readonly<Record<Scheme, Theme>> = {
  dark: createTheme('dark', 'rgba(91, 33, 182, 0.25)'),
  light: createTheme('light', 'rgba(109, 40, 217, 0.18)'),
};
