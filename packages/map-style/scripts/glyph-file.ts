import { PbfReader, PbfWriter } from 'pbf';

/** One letter shape of a map glyph file: a distance field with its place on the line. */
export type Glyph = {
  id: number;
  bitmap: Uint8Array;
  width: number;
  height: number;
  left: number;
  top: number;
  advance: number;
};

export type GlyphFile = { name: string; range: string; glyphs: Glyph[] };

const readGlyph = (tag: number, glyph: Glyph, pbf: PbfReader) => {
  if (tag === 1) glyph.id = pbf.readVarint();
  else if (tag === 2) glyph.bitmap = pbf.readBytes();
  else if (tag === 3) glyph.width = pbf.readVarint();
  else if (tag === 4) glyph.height = pbf.readVarint();
  else if (tag === 5) glyph.left = pbf.readSVarint();
  else if (tag === 6) glyph.top = pbf.readSVarint();
  else if (tag === 7) glyph.advance = pbf.readVarint();
};

const emptyGlyph = (): Glyph => ({
  id: 0,
  bitmap: new Uint8Array(),
  width: 0,
  height: 0,
  left: 0,
  top: 0,
  advance: 0,
});

const readStack = (tag: number, file: GlyphFile, pbf: PbfReader) => {
  if (tag === 1) file.name = pbf.readString();
  else if (tag === 2) file.range = pbf.readString();
  else if (tag === 3) file.glyphs.push(pbf.readMessage(readGlyph, emptyGlyph()));
};

/** Reads the glyph format of MapLibre: https://github.com/mapbox/node-fontnik/blob/master/proto/glyphs.proto */
export const readGlyphFile = (data: Uint8Array): GlyphFile =>
  new PbfReader(data).readFields<GlyphFile>(
    (tag, file, pbf) => {
      if (tag === 1) pbf.readMessage(readStack, file);
    },
    { name: '', range: '', glyphs: [] },
  );

const writeGlyph = (glyph: Glyph, pbf: PbfWriter) => {
  pbf.writeVarintField(1, glyph.id);
  if (glyph.bitmap.length > 0) pbf.writeBytesField(2, glyph.bitmap);
  pbf.writeVarintField(3, glyph.width);
  pbf.writeVarintField(4, glyph.height);
  pbf.writeSVarintField(5, glyph.left);
  pbf.writeSVarintField(6, glyph.top);
  pbf.writeVarintField(7, glyph.advance);
};

export const writeGlyphFile = (file: GlyphFile): Uint8Array => {
  const pbf = new PbfWriter();
  pbf.writeMessage(
    1,
    ({ name, range, glyphs }: GlyphFile, stack: PbfWriter) => {
      stack.writeStringField(1, name);
      stack.writeStringField(2, range);
      for (const glyph of glyphs) stack.writeMessage(3, writeGlyph, glyph);
    },
    file,
  );
  return pbf.finish();
};
