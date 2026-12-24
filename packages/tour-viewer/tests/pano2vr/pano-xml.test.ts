import { describe, expect, it } from 'vitest';
import { parsePanoXml } from '../../scripts/pano2vr/pano-xml.ts';
import { FACE_SIZE, FIXTURE_XML, TILE_SIZE } from './fixture.ts';

describe('parsePanoXml', () => {
  const tour = parsePanoXml(FIXTURE_XML);

  it('reads the rooms, the start room, the tiles and the start view', () => {
    expect(tour.startId).toBe('node2');
    expect(tour.rooms.map(({ id }) => id)).toEqual(['node2', 'node5']);
    expect(tour.rooms[0]).toMatchObject({
      title: 'Living Room / غرفة المعيشة',
      tileUrl: 'tiles/node2/cf_%c/l_%l/c_%x/tile_%y.jpg',
      faceSize: FACE_SIZE,
      level: 1,
      tileSize: TILE_SIZE,
      overlap: 1,
      start: { pan: -30, tilt: -10 },
    });
  });

  it('keeps only doors to other rooms that exist', () => {
    expect(tour.rooms[0]?.links).toEqual([{ to: 'node5', pan: 90, tilt: -5 }]);
    expect(tour.rooms[1]?.links).toEqual([{ to: 'node2', pan: -90, tilt: -5 }]);
  });

  it('carries nothing from info points, sounds or user data but the title', () => {
    const text = JSON.stringify(tour);
    for (const leak of ['example.com', '+964', 'Secret', '12.3456', '65.4321', 'song', 'music']) {
      expect(text).not.toContain(leak);
    }
  });

  it('refuses files that are not a tour, and tile paths that leave the folder', () => {
    expect(() => parsePanoXml('<tour><panorama')).toThrow(/not valid XML/);
    expect(() => parsePanoXml('<krpano/>')).toThrow(/not a Pano2VR tour/);
    const escape = FIXTURE_XML.replaceAll('tiles/node2/', '../../tiles/node2/');
    expect(() => parsePanoXml(escape)).toThrow(/unexpected tile path/);
  });

  it('refuses missing numbers, tiny tiles and faces too large to stitch', () => {
    const tiles = `leveltilesize="${String(TILE_SIZE)}"`;
    const face = `<level width="${String(FACE_SIZE)}"`;
    expect(() => parsePanoXml(FIXTURE_XML.replace('pan="-30"', ''))).toThrow(/no number in "pan"/);
    expect(() => parsePanoXml(FIXTURE_XML.replaceAll(tiles, 'leveltilesize="127"'))).toThrow(
      /leveltilesize/,
    );
    expect(() => parsePanoXml(FIXTURE_XML.replace(face, '<level width="8193"'))).toThrow(
      /"width" outside 1 to 8192/,
    );
    expect(() => parsePanoXml(FIXTURE_XML.replace(face, '<level width="8192"'))).not.toThrow();
  });

  it('refuses a DOCTYPE and files over 10 MB before reading them', () => {
    const doctype = FIXTURE_XML.replace('<tour', '<!DOCTYPE tour [<!ENTITY a "a">]>\n<tour');
    expect(() => parsePanoXml(doctype)).toThrow(/DOCTYPE/);
    const padding = `<!--${' '.repeat(10 * 1024 * 1024)}-->`;
    expect(() => parsePanoXml(`${FIXTURE_XML}${padding}`)).toThrow(/too large/);
  });

  it('refuses a start room that does not exist', () => {
    expect(() => parsePanoXml(FIXTURE_XML.replace('start="node2"', 'start="node7"'))).toThrow(
      /start room/,
    );
  });
});
