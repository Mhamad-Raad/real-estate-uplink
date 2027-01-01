import { FONTS, OPENFREEMAP_GLYPHS } from '@uplink/map-style';
import { describe, expect, it } from 'vitest';
import { withKurdishGlyphs } from './map-glyphs';

const requestOf = (font: string, range: string) =>
  encodeURI(OPENFREEMAP_GLYPHS.replace('{fontstack}', font).replace('{range}', range));

describe('withKurdishGlyphs', () => {
  it.each([...FONTS.regular, ...FONTS.bold])('takes the Kurdish letters of %s from us', (font) => {
    const ours = withKurdishGlyphs(requestOf(font, '64256-64511'));
    expect(decodeURI(ours?.url ?? '')).toContain(`${font}/64256-64511.pbf`);
    expect(ours?.url).not.toContain('openfreemap');
  });

  it('leaves every other request alone', () => {
    expect(withKurdishGlyphs(requestOf(FONTS.regular[0], '0-255'))).toBeUndefined();
    expect(withKurdishGlyphs('https://tiles.openfreemap.org/planet')).toBeUndefined();
  });
});
