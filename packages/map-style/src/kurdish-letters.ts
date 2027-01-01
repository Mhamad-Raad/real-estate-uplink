import type { Expression } from './expression.ts';

/** The code points the map draws a letter with, by its place in a word. */
type Forms = {
  readonly isolated: number;
  readonly final: number;
  /** A letter that joins only the one before it has no initial and no medial form. */
  readonly initial?: number;
  readonly medial?: number;
};

export type StandIn = {
  /** What is written in the name: a letter, or ڵا, which is drawn as one shape. */
  readonly letter: string;
  /** The letter the map gets in its place. */
  readonly standIn: string;
  readonly forms: Forms;
};

const joinsBoth = (isolated: number): Forms => ({
  isolated,
  final: isolated + 1,
  initial: isolated + 2,
  medial: isolated + 3,
});
const joinsBefore = (isolated: number): Forms => ({ isolated, final: isolated + 1 });

/**
 * The map draws one glyph per code point, so it can only join letters whose joined forms have code
 * points of their own. These Kurdish letters have none (ڤ has, but the phone's map library does not
 * know them) and would stand apart. Each is swapped for a letter that has them, joins in the same
 * way, and is not used in Kurdish, Arabic or Persian. Our glyph files (`glyphs/`) draw the Kurdish
 * letter under the stand-in's code points, so the map must never use this text with other glyphs.
 */
export const STAND_INS: readonly StandIn[] = [
  // Before ڵ alone, or the pair would be taken apart.
  { letter: 'ڵا', standIn: 'ۉ', forms: joinsBefore(0xfbe2) },
  { letter: 'ێ', standIn: 'ې', forms: joinsBoth(0xfbe4) },
  { letter: 'ڵ', standIn: 'ڻ', forms: joinsBoth(0xfba0) },
  { letter: 'ڤ', standIn: 'ٹ', forms: joinsBoth(0xfb66) },
  { letter: 'ڕ', standIn: 'ڑ', forms: joinsBefore(0xfb8c) },
  { letter: 'ە', standIn: 'ے', forms: joinsBefore(0xfbae) },
];

const ZERO_WIDTH_NON_JOINER = '\u200c';

const replaced = (text: Expression, from: string, to: string): Expression => [
  'join',
  ['split', text, from],
  to,
];

/** A name as the map must get it, so that its Kurdish letters join. */
export const joinedLetters = (name: Expression): Expression =>
  STAND_INS.reduce<Expression>(
    (text, { letter, standIn, forms }) => {
      const swapped = replaced(text, letter, standIn);
      // It does nothing after a letter that never joins the next one, but the web map draws a letter
      // with this mark from the browser's fonts, which would show the stand-in itself.
      return forms.medial === undefined
        ? replaced(swapped, `${standIn}${ZERO_WIDTH_NON_JOINER}`, standIn)
        : swapped;
    },
    // A street with no name has no text; `split` takes nothing but text.
    ['to-string', name],
  );
