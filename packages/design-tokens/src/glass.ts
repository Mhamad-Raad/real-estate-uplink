import { color } from './color.ts';

type GlassToken = {
  /** Style for the system Liquid Glass view on iOS 26 and later. */
  readonly native: 'regular' | 'clear';
  readonly nativeTint?: string;
  readonly interactive: boolean;
  /** Used on Android and older iOS: a blurred layer under a tint. Zero means no live blur. */
  readonly blur: number;
  readonly tint: string;
  readonly border: string;
};

const BORDER = 'rgba(242, 240, 234, 0.08)';

export const glass = {
  bar: {
    native: 'regular',
    nativeTint: 'rgba(23, 21, 31, 0.35)',
    interactive: false,
    blur: 24,
    tint: 'rgba(23, 21, 31, 0.72)',
    border: BORDER,
  },
  pill: {
    native: 'regular',
    interactive: true,
    blur: 16,
    tint: 'rgba(23, 21, 31, 0.65)',
    border: BORDER,
  },
  sheet: {
    native: 'regular',
    interactive: false,
    blur: 0,
    tint: 'rgba(18, 15, 26, 0.96)',
    border: BORDER,
  },
  clear: {
    native: 'clear',
    interactive: true,
    blur: 12,
    tint: 'rgba(11, 10, 16, 0.35)',
    border: BORDER,
  },
} as const satisfies Record<string, GlassToken>;

/** Replaces every glass level when the user turns on Reduce Transparency. */
export const solidGlass = { tint: color.surface, border: color.line } as const;

export type GlassLevel = keyof typeof glass;
