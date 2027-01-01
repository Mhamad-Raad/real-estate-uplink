import { themes } from '@uplink/design-tokens';
import { PIN_IMAGE, PIN_SOURCE, pinLayers } from './pin-layers';

describe('pinLayers', () => {
  const layers = pinLayers(themes.dark, 'slemani-4');
  const byId = (id: string) => layers.find((layer) => layer.id === id);

  it('draws soft circles, clusters, their counts, then prices, the tapped one on top', () => {
    expect(layers.map(({ id }) => id)).toEqual([
      'soft',
      'soft-selected',
      'cluster',
      'cluster-count',
      'price',
      'price-selected',
    ]);
    for (const layer of layers) expect(layer.source).toBe(PIN_SOURCE);
  });

  it('paints clusters purple in both modes, with a light count and ring', () => {
    for (const theme of [themes.dark, themes.light]) {
      const drawn = pinLayers(theme, undefined);
      const cluster = drawn.find(({ id }) => id === 'cluster');
      const count = drawn.find(({ id }) => id === 'cluster-count');
      const light = theme.scheme === 'dark' ? theme.color.text : theme.color.bg;
      expect(cluster?.type === 'circle' && cluster.paint).toMatchObject({
        'circle-color': theme.color.purple,
        'circle-stroke-color': light,
      });
      expect(count?.type === 'symbol' && count.paint?.['text-color']).toBe(light);
    }
  });

  it('puts prices on the pill image, and splits the tapped pin out by its id', () => {
    const price = byId('price');
    const selected = byId('price-selected');
    if (price?.type !== 'symbol' || selected?.type !== 'symbol') throw new Error('not symbols');
    expect(price.layout?.['icon-image']).toBe(PIN_IMAGE);
    expect(price.layout?.['text-field']).toEqual(['get', 'label']);
    expect(price.filter).toEqual([
      'all',
      ['!', ['has', 'point_count']],
      ['!', ['==', ['get', 'precision'], 'approximate']],
      ['!', ['==', ['get', 'id'], 'slemani-4']],
    ]);
    expect(selected.filter).toEqual([
      'all',
      ['!', ['has', 'point_count']],
      ['!', ['==', ['get', 'precision'], 'approximate']],
      ['==', ['get', 'id'], 'slemani-4'],
    ]);
    expect(price.paint?.['icon-color']).toBe(themes.dark.color.surface);
    expect(selected.paint?.['icon-color']).toBe(themes.dark.color.accent);
    expect(selected.paint?.['text-color']).toBe(themes.dark.color.onAccent);
  });

  it('draws an approximate place as a see-through circle that keeps its size on the ground', () => {
    const soft = byId('soft');
    const selected = byId('soft-selected');
    if (soft?.type !== 'circle' || selected?.type !== 'circle') throw new Error('not circles');
    expect(soft.filter).toEqual([
      'all',
      ['!', ['has', 'point_count']],
      ['==', ['get', 'precision'], 'approximate'],
      ['!', ['==', ['get', 'id'], 'slemani-4']],
    ]);
    expect(soft.paint?.['circle-opacity']).toBeLessThan(0.3);
    // Six zooms closer, six times doubled.
    expect(soft.paint?.['circle-radius']).toEqual([
      'interpolate',
      ['exponential', 2],
      ['zoom'],
      12,
      ['get', 'radius'],
      18,
      ['*', ['get', 'radius'], 64],
    ]);
    expect(selected.filter).toContainEqual(['==', ['get', 'id'], 'slemani-4']);
    expect(selected.paint?.['circle-opacity']).toBeGreaterThan(0.3);
  });
});
