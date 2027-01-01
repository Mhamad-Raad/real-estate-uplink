/**
 * Makes the map's glyph files (`glyphs/`) again:
 *
 *   pnpm --filter @uplink/map-style glyphs
 *
 * They are OpenFreeMap's own files for the scripts on our maps, with the joined Kurdish letters drawn
 * under their stand-ins (`src/kurdish-letters.ts`) from the same font, Noto Naskh Arabic 1.06.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { create, type Font } from 'fontkit';
import { GLYPH_RANGES, KURDISH_RANGE, OPENFREEMAP_GLYPHS } from '../src/glyphs.ts';
import { STAND_INS, type StandIn } from '../src/kurdish-letters.ts';
import { drawGlyph } from './distance-field.ts';
import { readGlyphFile, writeGlyphFile, type Glyph } from './glyph-file.ts';

/** The fonts OpenFreeMap's files are made from, at a fixed version. */
const FONT_SOURCE =
  'https://raw.githubusercontent.com/openmaptiles/fonts/d48c5fce2fc58b55c98d353558d807cac45e7262/noto-sans';
const FONTS = [
  { name: 'Noto Sans Regular', file: 'NotoNaskhArabic-Regular.ttf' },
  { name: 'Noto Sans Bold', file: 'NotoNaskhArabic-Bold.ttf' },
] as const;
const OUTPUT = new URL('../glyphs/', import.meta.url);

/** Asks a font for the joined form of a letter, as if another letter stood on that side. */
const JOINER = '\u200d';

const download = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
};

const shapeOf = (font: Font, text: string) => {
  const drawn = font.layout(text).glyphs.filter(({ path }) => path.commands.length > 0);
  const [glyph] = drawn;
  if (glyph === undefined || drawn.length > 1) throw new Error(`"${text}" is not one shape.`);
  return glyph;
};

const kurdishGlyphs = (font: Font, { letter, forms }: StandIn): Glyph[] => {
  const draw = (id: number, text: string) => drawGlyph(id, shapeOf(font, text), font);
  return [
    draw(forms.isolated, letter),
    draw(forms.final, `${JOINER}${letter}`),
    ...(forms.initial === undefined ? [] : [draw(forms.initial, `${letter}${JOINER}`)]),
    ...(forms.medial === undefined ? [] : [draw(forms.medial, `${JOINER}${letter}${JOINER}`)]),
  ];
};

const withKurdish = (data: Uint8Array, font: Font) => {
  const file = readGlyphFile(data);
  const kurdish = new Map(
    STAND_INS.flatMap((standIn) => kurdishGlyphs(font, standIn)).map((glyph) => [glyph.id, glyph]),
  );
  const others = file.glyphs.filter(({ id }) => !kurdish.has(id));
  const glyphs = [...others, ...kurdish.values()].sort((a, b) => a.id - b.id);
  return writeGlyphFile({ ...file, glyphs });
};

for (const { name, file } of FONTS) {
  const font = create(await download(`${FONT_SOURCE}/${file}`)) as Font;
  const folder = new URL(`${encodeURIComponent(name)}/`, OUTPUT);
  await mkdir(folder, { recursive: true });
  for (const range of GLYPH_RANGES) {
    const url = OPENFREEMAP_GLYPHS.replace('{fontstack}', name).replace('{range}', range);
    const data = await download(url);
    await writeFile(
      new URL(`${range}.pbf`, folder),
      range === KURDISH_RANGE ? withKurdish(data, font) : data,
    );
  }
}
