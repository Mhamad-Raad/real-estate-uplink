import { palettes, type Palette, type Scheme } from './color.ts';

export type GlassLevel = 'bar' | 'pill' | 'sheet' | 'clear';

export type GlassToken = {
  /** Style for the system Liquid Glass view on iOS 26 and later. */
  readonly native: 'regular' | 'clear';
  readonly nativeTint?: string;
  /** Behind text on the system glass, where the usual scrim is too light. */
  readonly nativeScrim?: string;
  readonly interactive: boolean;
  /** Used on Android and older iOS: a blurred layer under a tint. Zero means no live blur. */
  readonly blur: number;
  readonly tint: string;
  readonly border: string;
};

type Base = {
  readonly border: string;
  readonly nativeTint: string;
  readonly clearScrim: string;
} & Readonly<Record<`${GlassLevel}Tint`, string>>;

const createGlass = (base: Base): Readonly<Record<GlassLevel, GlassToken>> => ({
  bar: {
    native: 'regular',
    nativeTint: base.nativeTint,
    interactive: false,
    blur: 24,
    tint: base.barTint,
    border: base.border,
  },
  pill: {
    native: 'regular',
    interactive: true,
    blur: 16,
    tint: base.pillTint,
    border: base.border,
  },
  sheet: {
    native: 'regular',
    interactive: false,
    blur: 0,
    tint: base.sheetTint,
    border: base.border,
  },
  clear: {
    native: 'clear',
    // Clear glass adds no tint of its own on iOS 26, so the scrim alone must carry the text.
    nativeScrim: base.clearScrim,
    interactive: true,
    blur: 12,
    tint: base.clearTint,
    border: base.border,
  },
});

/** Replaces every glass level when the user turns on Reduce Transparency. */
const createSolidGlass = ({ surface, line }: Palette) => ({ tint: surface, border: line });

export const glass: Readonly<Record<Scheme, Readonly<Record<GlassLevel, GlassToken>>>> = {
  dark: createGlass({
    border: 'rgba(242, 240, 234, 0.08)',
    nativeTint: 'rgba(23, 21, 31, 0.35)',
    barTint: 'rgba(23, 21, 31, 0.72)',
    pillTint: 'rgba(23, 21, 31, 0.65)',
    sheetTint: 'rgba(18, 15, 26, 0.96)',
    clearTint: 'rgba(11, 10, 16, 0.35)',
    clearScrim: 'rgba(11, 10, 16, 0.7)',
  }),
  light: createGlass({
    border: 'rgba(21, 18, 29, 0.1)',
    nativeTint: 'rgba(255, 255, 255, 0.35)',
    barTint: 'rgba(255, 255, 255, 0.72)',
    pillTint: 'rgba(255, 255, 255, 0.65)',
    sheetTint: 'rgba(255, 255, 255, 0.96)',
    clearTint: 'rgba(255, 255, 255, 0.35)',
    clearScrim: 'rgba(248, 246, 241, 0.7)',
  }),
};

export const solidGlass = {
  dark: createSolidGlass(palettes.dark),
  light: createSolidGlass(palettes.light),
} as const satisfies Record<Scheme, object>;
