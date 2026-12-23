import { describe, expect, it } from 'vitest';
import { themes } from '@uplink/design-tokens';
import { LOCALES } from '@uplink/i18n';
import { createMapStyle, FONTS, MAP_ATTRIBUTION } from '../src/index.ts';

const { dark, light } = themes;
const style = createMapStyle(dark.color, 'ckb');

const layerById = (id: string) => style.layers.find((layer) => layer.id === id);

describe('createMapStyle', () => {
  it('uses free OpenFreeMap tiles and fonts, with the required attribution', () => {
    expect(style.sources).toEqual({
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: MAP_ATTRIBUTION,
      },
    });
    for (const name of ['OpenFreeMap', 'OpenMapTiles', 'OpenStreetMap']) {
      expect(MAP_ATTRIBUTION).toContain(name);
    }
    expect(style.glyphs).toBe('https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf');
  });

  it('draws only from the tile source and has unique layer ids', () => {
    const ids = style.layers.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const layer of style.layers) {
      if ('source' in layer) expect(layer.source).toBe('openmaptiles');
    }
  });

  it('takes its colours from the palette of the mode', () => {
    expect(layerById('background')).toMatchObject({ paint: { 'background-color': dark.color.bg } });
    expect(createMapStyle(light.color, 'ckb').layers[0]).toMatchObject({
      paint: { 'background-color': light.color.bg },
    });
  });

  it('writes every name in a font with Arabic letters, with a halo', () => {
    const symbols = style.layers.filter((layer) => layer.type === 'symbol');
    expect(symbols.map(({ id }) => id)).toEqual(['street-name', 'area-name', 'city-name']);
    const fonts: readonly (readonly string[])[] = [FONTS.regular, FONTS.bold];
    for (const layer of symbols) {
      expect(fonts).toContainEqual(layer.layout?.['text-font']);
      expect(layer.paint?.['text-halo-color']).toBe(dark.color.bg);
    }
  });

  it.each([
    ['ckb', ['coalesce', ['get', 'name:ckb'], ['get', 'name'], ['get', 'name:ar']]],
    ['ar', ['coalesce', ['get', 'name:ar'], ['get', 'name']]],
    [
      'en',
      ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']],
    ],
  ] as const)('shows names in %s first, then the local name', (locale, expected) => {
    const layer = createMapStyle(dark.color, locale).layers.find(({ id }) => id === 'area-name');
    expect(layer?.type === 'symbol' && layer.layout?.['text-field']).toEqual(expected);
  });

  it('builds a valid style for every language', () => {
    for (const locale of LOCALES) {
      expect(createMapStyle(dark.color, locale).version).toBe(8);
    }
  });
});
