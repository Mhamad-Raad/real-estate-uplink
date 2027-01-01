import { readFileSync } from 'node:fs';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { readGlyphFile } from '../scripts/glyph-file.ts';
import { FONTS, GLYPH_RANGES, KURDISH_RANGE } from '../src/index.ts';
import { joinedLetters, STAND_INS } from '../src/kurdish-letters.ts';

const parsed = createExpression(joinedLetters(['get', 'name']), 'text-field');

const drawn = (properties: Record<string, string>): unknown => {
  if (parsed.result === 'error') throw new Error(JSON.stringify(parsed.value));
  return parsed.value.evaluateWithoutErrorHandling({ zoom: 14 }, { type: 'Point', properties });
};

const glyphsOf = (font: string, range: string) =>
  new Map(
    readGlyphFile(
      readFileSync(new URL(`../glyphs/${font}/${range}.pbf`, import.meta.url)),
    ).glyphs.map((glyph) => [glyph.id, glyph]),
  );

describe('joinedLetters', () => {
  it.each([
    ['سلێمانی', 'سلېمانی'],
    ['بەکرەجۆ', 'بےکرےجۆ'],
    ['بەرانان', 'بےرانان'],
    ['هەڵۆ', 'هےڻۆ'],
    ['گەڕەک', 'گےڑےک'],
    ['ڤیان', 'ٹیان'],
  ])('writes every Kurdish letter of %s as one the map can join', (name, expected) => {
    expect(drawn({ name })).toBe(expected);
  });

  it('takes ڵا as one shape', () => {
    expect(drawn({ name: 'قەڵای هەڵا' })).toBe('قےۉی هےۉ');
  });

  it('drops a non-joiner after a letter that never joins the next one, and keeps it elsewhere', () => {
    expect(drawn({ name: 'نە\u200cخۆش' })).toBe('نےخۆش');
    expect(drawn({ name: 'می\u200cخ' })).toBe('می\u200cخ');
  });

  it.each(['شارع سالم', 'Erbil 100', 'خیابان'])('leaves %s as it is', (name) => {
    expect(drawn({ name })).toBe(name);
  });

  it('gives no text for a place with no name', () => {
    expect(drawn({})).toBe('');
  });
});

describe('STAND_INS', () => {
  // Both map libraries find a letter's shapes in Unicode's presentation forms.
  it.each(STAND_INS)('$standIn has a code point for every shape it is drawn in', (standIn) => {
    for (const id of Object.values(standIn.forms)) {
      expect(String.fromCodePoint(id).normalize('NFKC')).toBe(standIn.standIn);
    }
  });
});

describe.each([...FONTS.regular, ...FONTS.bold])('the glyph files of %s', (font) => {
  it.each(GLYPH_RANGES)('cover %s', (range) => {
    const [first = 0, last = 0] = range.split('-').map(Number);
    const ids = [...glyphsOf(font, range).keys()];
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => id >= first && id <= last)).toBe(true);
  });

  it('draw the Kurdish letter under its stand-in', () => {
    const joined = glyphsOf(font, KURDISH_RANGE);
    const alone = glyphsOf(font, '1536-1791');
    const singles = STAND_INS.filter(({ letter }) => letter.length === 1);
    expect(singles).toHaveLength(5);
    for (const { letter, standIn, forms } of singles) {
      const shape = joined.get(forms.isolated);
      // The same letter from OpenFreeMap's own file; outlines are rounded to a pixel apart.
      const real = alone.get(letter.codePointAt(0) ?? 0);
      const other = alone.get(standIn.codePointAt(0) ?? 0);
      expect(shape?.advance).toBe(real?.advance);
      expect(Math.abs((shape?.width ?? 0) - (real?.width ?? 9))).toBeLessThanOrEqual(1);
      expect(Math.abs((shape?.height ?? 0) - (real?.height ?? 9))).toBeLessThanOrEqual(1);
      expect([shape?.width, shape?.height, shape?.advance]).not.toEqual([
        other?.width,
        other?.height,
        other?.advance,
      ]);
    }
  });

  it('draw another shape for each place in a word', () => {
    const joined = glyphsOf(font, KURDISH_RANGE);
    for (const { forms } of STAND_INS) {
      const shapes = Object.values(forms).map((id) => joined.get(id)?.bitmap.join());
      expect(shapes).not.toContain(undefined);
      expect(new Set(shapes).size).toBe(shapes.length);
    }
  });
});
