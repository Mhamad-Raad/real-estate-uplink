import type { GlassMode } from './glass-mode';

/** What a glass surface turns into: system Liquid Glass, live blur, a tint alone, or solid. */
export type GlassSurface = 'liquid' | 'blur' | 'tint' | 'solid';

type GlassSurfaceInput = {
  readonly mode: GlassMode;
  readonly hasLiquidGlass: boolean;
  readonly isReduceTransparency: boolean;
  /** The level asks for blur, and the platform can blur here (Android needs a blur target). */
  readonly canBlur: boolean;
};

export const chooseGlassSurface = ({
  mode,
  hasLiquidGlass,
  isReduceTransparency,
  canBlur,
}: GlassSurfaceInput): GlassSurface => {
  const fallback = canBlur ? 'blur' : 'tint';
  switch (mode) {
    case 'auto':
      if (isReduceTransparency) return 'solid';
      return hasLiquidGlass ? 'liquid' : fallback;
    case 'blur':
      return fallback;
    case 'tint':
      return 'tint';
    case 'solid':
      return 'solid';
  }
};
