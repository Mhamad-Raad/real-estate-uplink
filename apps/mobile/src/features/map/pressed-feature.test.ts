import { clusterZoom, firstOfStack, largestCluster, pressedFeature } from './pressed-feature';

const point = (properties: GeoJSON.GeoJsonProperties): GeoJSON.Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [45.43, 35.56] },
  properties,
});

const cluster = point({ cluster: true, cluster_id: 7, point_count: 12 });
const pin = point({ id: 'slemani-3', label: '$120k' });

describe('pressedFeature', () => {
  it('reads a cluster with its id and place', () => {
    expect(pressedFeature([cluster])).toEqual({
      kind: 'cluster',
      clusterId: 7,
      count: 12,
      lngLat: [45.43, 35.56],
    });
  });

  it('reads a pin by its id', () => {
    expect(pressedFeature([pin])).toEqual({ kind: 'pin', id: 'slemani-3' });
  });

  it('reads how wide the soft circle of an approximate place is', () => {
    const soft = point({ id: 'slemani-4', label: '$1', precision: 'approximate', radius: 19.3 });
    expect(pressedFeature([soft])).toEqual({ kind: 'pin', id: 'slemani-4', softRadius: 19.3 });
    const exact = point({ id: 'slemani-5', label: '$1', precision: 'exact', radius: 19.3 });
    expect(pressedFeature([exact])).toEqual({ kind: 'pin', id: 'slemani-5' });
  });

  it('takes the top-most feature', () => {
    expect(pressedFeature([pin, cluster])).toEqual({ kind: 'pin', id: 'slemani-3' });
  });

  it('skips features that are neither, and handles an empty tap', () => {
    expect(pressedFeature([])).toBeUndefined();
    expect(pressedFeature([point(null), point({ id: 4 }), pin])).toEqual({
      kind: 'pin',
      id: 'slemani-3',
    });
    expect(pressedFeature([point({ cluster: true, cluster_id: '7' })])).toBeUndefined();
  });

  it('ignores a cluster without a point', () => {
    const line: GeoJSON.Feature = {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [] },
      properties: { cluster: true, cluster_id: 1 },
    };
    expect(pressedFeature([line])).toBeUndefined();
  });
});

describe('firstOfStack', () => {
  const at = (id: string, coordinates: [number, number]): GeoJSON.Feature => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { id },
  });

  it('gives the first house when all share one point', () => {
    expect(firstOfStack([at('a', [45.43, 35.56]), at('b', [45.43, 35.56])])).toBe('a');
  });

  it('gives none when zooming can part them, or the map listed nothing', () => {
    expect(firstOfStack([at('a', [45.43, 35.56]), at('b', [45.431, 35.56])])).toBeUndefined();
    expect(firstOfStack([at('a', [45.43, 35.56]), at('b', [45.43, 35.561])])).toBeUndefined();
    expect(firstOfStack([])).toBeUndefined();
  });
});

describe('largestCluster', () => {
  it('picks the cluster with the most houses and skips pins', () => {
    const big = point({ cluster: true, cluster_id: 9, point_count: 40 });
    expect(largestCluster([cluster, pin, big])).toMatchObject({ clusterId: 9, count: 40 });
  });

  it('keeps the first of two equal clusters, and finds none among pins', () => {
    const twin = point({ cluster: true, cluster_id: 8, point_count: 12 });
    expect(largestCluster([cluster, twin])).toMatchObject({ clusterId: 7 });
    expect(largestCluster([pin])).toBeUndefined();
  });
});

describe('clusterZoom', () => {
  it('zooms to where the cluster falls apart, within the limits', () => {
    expect(clusterZoom(13, 18)).toBe(13);
    expect(clusterZoom(22, 18)).toBe(18);
    expect(clusterZoom(-1, 18)).toBe(0);
  });
});
