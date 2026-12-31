import { describe, expect, it } from 'vitest';
import { parsePanoXml } from '../src/pano-xml.ts';
import { FIXTURE_XML } from '../src/testing.ts';
import { tourFromPano2vr } from '../src/tour.ts';

describe('tourFromPano2vr', () => {
  const source = parsePanoXml(FIXTURE_XML);

  it('gives rooms our ids, our directions and their names', () => {
    const { startSceneId, scenes } = tourFromPano2vr(source);
    expect(startSceneId).toBe('room-1');
    expect(scenes.map(({ id, roomId, name }) => [id, roomId, name])).toEqual([
      ['room-1', 'node2', 'Living Room'],
      ['room-2', 'node5', 'Bedroom'],
    ]);
    expect(scenes[0]?.initialView.yaw).toBeCloseTo(Math.PI / 6);
    expect(scenes[0]?.links).toHaveLength(1);
    expect(scenes[0]?.links[0]?.to).toBe('room-2');
    expect(scenes[0]?.links[0]?.yaw).toBeCloseTo((3 * Math.PI) / 2);
  });

  it('takes names by Pano2VR room id', () => {
    const { scenes } = tourFromPano2vr(source, new Map([['node5', 'Guest room']]));
    expect(scenes.map(({ name }) => name)).toEqual(['Living Room', 'Guest room']);
  });
});
