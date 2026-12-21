import { themes } from '@uplink/design-tokens';

// The tour is dark in both modes, as DESIGN.md asks.
const { color } = themes.dark;

/** The page's colors, from the design tokens, as CSS variables for styles.css. */
export const BRAND_COLORS = {
  '--uplink-panorama': color.bg,
  '--uplink-accent': color.accent,
  '--uplink-text': color.text,
  '--uplink-chip': color.bg,
} as const;

/** Behind the panorama while its first image loads. */
export const PANORAMA_COLOR = color.bg;

export const applyBrandColors = (root: HTMLElement) => {
  for (const [name, value] of Object.entries(BRAND_COLORS)) root.style.setProperty(name, value);
};
