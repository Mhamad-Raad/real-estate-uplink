import { fontFamily, typography, type FontFamily, type TextStyle } from '@uplink/design-tokens';
import { messages } from '@uplink/i18n/messages';
import { create, type Font } from 'fontkit';
import { readFileSync } from 'node:fs';
import { fontFiles } from './fonts.config';

const FAMILIES: FontFamily[] = ['arabic', 'latin', 'mono'];
const KURDISH = 'ئابپتجچحخدرڕزژسشعغفڤقکگلڵمنوۆهەیێ،؛؟';
const ARABIC = 'ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي';
const NUMBERS = '0123456789$.,/·²';

const load = (path: string) => create(readFileSync(path)) as Font;
const missing = (font: Font, text: string) =>
  [...new Set(text)].filter((letter) => !font.hasGlyphForCodePoint(letter.codePointAt(0) ?? 0));

describe.each(FAMILIES)('%s font files', (family) => {
  const files = fontFiles(family);

  it('carry the family name used in styles', () => {
    for (const { path } of files) {
      const { familyName, name } = load(path) as Font & {
        name: { records: { preferredFamily?: Record<string, string> } };
      };
      expect(name.records.preferredFamily?.en ?? familyName).toBe(fontFamily[family]);
    }
  });

  it('cover every weight in the text styles', () => {
    const styles = Object.values(typography).flatMap((set): TextStyle[] => Object.values(set));
    const used = styles.filter((style) => style.family === family).map(({ weight }) => weight);
    expect(files.map(({ weight }) => weight)).toEqual(expect.arrayContaining(used));
  });

  it('have the digits and signs used in prices', () => {
    for (const { path } of files) expect(missing(load(path), NUMBERS)).toEqual([]);
  });
});

it('has every Kurdish and Arabic letter, and every letter in our messages', () => {
  const words = JSON.stringify([messages.ckb, messages.ar]);
  for (const { path } of fontFiles('arabic')) {
    expect(missing(load(path), KURDISH + ARABIC + words)).toEqual([]);
  }
});
