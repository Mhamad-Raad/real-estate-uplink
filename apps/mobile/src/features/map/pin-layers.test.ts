import { themes } from '@uplink/design-tokens';
import { PIN_IMAGE, PIN_SOURCE, pinLayers } from './pin-layers';

describe('pinLayers', () => {
  const layers = pinLayers(themes.dark, 'slemani-4');

  it('draws clusters, their counts, then prices on top, all from the pins', () => {
    expect(layers.map(({ id }) => id)).toEqual(['cluster', 'cluster-count', 'price']);
    for (const layer of layers) expect(layer.source).toBe(PIN_SOURCE);
  });

  it('paints clusters purple in both modes, with a light count', () => {
    for (const theme of [themes.dark, themes.light]) {
      const [cluster, count] = pinLayers(theme, undefined);
      expect(cluster?.type === 'circle' && cluster.paint?.['circle-color']).toBe(
        theme.color.purple,
      );
      const countColor = count?.type === 'symbol' && count.paint?.['text-color'];
      expect(countColor).toBe(theme.scheme === 'dark' ? theme.color.text : theme.color.bg);
    }
  });

  it('puts prices on the pill image and lifts the selected one', () => {
    const price = layers[2];
    expect(price?.type).toBe('symbol');
    if (price?.type !== 'symbol') return;
    expect(price.layout?.['icon-image']).toBe(PIN_IMAGE);
    expect(price.layout?.['text-field']).toEqual(['get', 'label']);
    expect(price.paint?.['icon-color']).toEqual([
      'case',
      ['==', ['get', 'id'], 'slemani-4'],
      themes.dark.color.accent,
      themes.dark.color.surface,
    ]);
  });
});
