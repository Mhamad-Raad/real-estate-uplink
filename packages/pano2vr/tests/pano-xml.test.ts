import { PANO_XML_MAX_BYTES } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { Pano2vrError, type Pano2vrProblem } from '../src/errors.ts';
import { parsePanoXml } from '../src/pano-xml.ts';
import { roomFiles } from '../src/room-files.ts';
import { FIXTURE_FACTS, FIXTURE_XML } from '../src/testing.ts';

const problemOf = (xml: string): [Pano2vrProblem, number | null] | 'read' => {
  try {
    parsePanoXml(xml);
  } catch (error) {
    if (error instanceof Pano2vrError) return [error.code, error.room];
    throw error;
  }
  return 'read';
};

/** The fixture with one piece changed, which must be there to change. */
const changed = (from: string | RegExp, to: string) => {
  const xml = FIXTURE_XML.replace(from, to);
  expect(xml).not.toBe(FIXTURE_XML);
  return xml;
};

const DOOR = '<hotspot url="{node5}" pan="90" tilt="-5" skinid="ht_node" title="Bedroom"/>';
const BIG_LEVEL = `<level width="${String(FIXTURE_FACTS.faceSize)}"`;

const manyRooms = (count: number) => {
  const [, panorama = ''] = /(<panorama id="node2">[^]*?<\/panorama>)/.exec(FIXTURE_XML) ?? [];
  const rooms = Array.from({ length: count }, (_, index) =>
    panorama.replaceAll('node2', `node${String(index)}`),
  );
  return `<tour start="node0">${rooms.join('')}</tour>`;
};

describe('parsePanoXml', () => {
  const tour = parsePanoXml(FIXTURE_XML);

  it('reads the rooms, the start room, the tiles and the start view', () => {
    expect(tour.startId).toBe('node2');
    expect(tour.rooms.map(({ id }) => id)).toEqual(['node2', 'node5']);
    expect(tour.rooms[0]).toMatchObject({
      ...FIXTURE_FACTS,
      title: 'Living Room / غرفة المعيشة',
      tileUrl: 'tiles/node2/cf_%c/l_%l/c_%x/tile_%y.jpg',
      level: 1,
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

  it('refuses files that are not a tour, or have no rooms', () => {
    expect(problemOf('<tour><panorama')).toEqual(['not_pano2vr', null]);
    expect(problemOf('<krpano/>')).toEqual(['not_pano2vr', null]);
    expect(problemOf('<html><tour/></html>')).toEqual(['not_pano2vr', null]);
    expect(problemOf('<tour start="node1"/>')).toEqual(['no_rooms', null]);
  });

  it('refuses a DOCTYPE, and files over 2 MB, also when only their bytes are too many', () => {
    expect(problemOf(changed('<tour', '<!DOCTYPE tour [<!ENTITY a "a">]>\n<tour'))).toEqual([
      'not_pano2vr',
      null,
    ]);
    const padded = (character: string, count: number) =>
      `${FIXTURE_XML}<!--${character.repeat(count)}-->`;
    expect(problemOf(padded(' ', PANO_XML_MAX_BYTES))).toEqual(['too_large', null]);
    expect(problemOf(padded('ک', PANO_XML_MAX_BYTES / 2))).toEqual(['too_large', null]);
    expect(problemOf(padded(' ', PANO_XML_MAX_BYTES - 10_000))).toBe('read');
  });

  it('takes 60 rooms and refuses more, thousands included', () => {
    expect(parsePanoXml(manyRooms(60)).rooms).toHaveLength(60);
    expect(problemOf(manyRooms(61))).toEqual(['too_many_rooms', null]);
    expect(problemOf(`<tour>${'<panorama/>'.repeat(50_000)}</tour>`)).toEqual([
      'too_many_rooms',
      null,
    ]);
  });

  it('refuses rooms with the same id or an id of another form, and a start that is not there', () => {
    expect(problemOf(changed('id="node5"', 'id="node2"'))).toEqual(['broken_tour', null]);
    expect(problemOf(changed('id="node5"', 'id="__proto__"'))).toEqual(['broken_tour', 2]);
    expect(problemOf(changed('id="node5"', ''))).toEqual(['broken_tour', 2]);
    expect(problemOf(changed('start="node2"', 'start="node7"'))).toEqual(['broken_tour', null]);
  });

  it('starts in the first room when the tour does not say where', () => {
    expect(parsePanoXml(changed('start="node2"', '')).startId).toBe('node2');
  });

  it('takes 12 doors in a room and refuses more; doors to nowhere do not count', () => {
    expect(problemOf(changed(DOOR, DOOR.repeat(12)))).toBe('read');
    expect(problemOf(changed(DOOR, DOOR.repeat(13)))).toEqual(['too_many_doors', 1]);
    expect(problemOf(changed(DOOR, DOOR.repeat(5000)))).toEqual(['too_many_doors', 1]);
    const nowhere = changed(DOOR, DOOR.replace('node5', 'node77').repeat(5000));
    expect(parsePanoXml(nowhere).rooms[0]?.links).toEqual([]);
  });

  it.each(['', 'NaN', 'Infinity', '-Infinity', '1e999', '1e40', '3601', '0x10', '1,5', '12abc'])(
    'refuses the angle "%s" in a start view and in a door',
    (angle) => {
      expect(problemOf(changed('pan="-30"', `pan="${angle}"`))).toEqual(['broken_tour', 1]);
      expect(problemOf(changed('tilt="-10"', `tilt="${angle}"`))).toEqual(['broken_tour', 1]);
      expect(problemOf(changed('pan="90"', `pan="${angle}"`))).toEqual(['broken_tour', 1]);
    },
  );

  it('refuses a room without a start view, and reads the ways Pano2VR writes an angle', () => {
    expect(problemOf(changed('<start pan="-30" tilt="-10" fov="70"/>', ''))).toEqual([
      'broken_tour',
      1,
    ]);
    for (const [written, pan] of [
      ['-123.45', -123.45],
      ['360', 360],
      ['1.5e-05', 0.000_015],
      [' 12.5 ', 12.5],
    ] as const) {
      expect(parsePanoXml(changed('pan="-30"', `pan="${written}"`)).rooms[0]?.start.pan).toBe(pan);
    }
  });

  it.each([
    '../../tiles/node2/cf_%c/l_%l/c_%x/tile_%y.jpg',
    'tiles/../../cf_%c/l_%l/c_%x/tile_%y.jpg',
    '/etc/cf_%c/l_%l/c_%x/tile_%y.jpg',
    'C:/cf_%c/l_%l/c_%x/tile_%y.jpg',
    'https://example.com/cf_%c/l_%l/c_%x/tile_%y.jpg',
    './tiles/cf_%c/l_%l/c_%x/tile_%y.jpg',
    'tiles//cf_%c/l_%l/c_%x/tile_%y.jpg',
    'tiles\\cf_%c\\l_%l\\c_%x\\tile_%y.jpg',
    '.ssh/cf_%c/l_%l/c_%x/tile_%y.jpg',
    'tiles/cf_%c/l_%l/c_%x/tile_%y.png',
    'tiles/cf_%c/l_%l/c_%x/tile.jpg',
    'tiles/cf_%c/l_%l/c_%x/c_%x/tile_%y.jpg',
    `${'a'.repeat(200)}/cf_%c/l_%l/c_%x/tile_%y.jpg`,
    `${'a/'.repeat(100_000)}cf_%c/l_%l/c_%x/tile_%y.jpg!`,
    '',
  ])('refuses a tile path that is not a plain one in the folder (%#)', (path) => {
    const pattern = 'tiles/node2/cf_%c/l_%l/c_%x/tile_%y.jpg';
    expect(problemOf(changed(pattern, path))).toEqual(['unexpected_tiles', 1]);
  });

  it('refuses tiles and faces of sizes no export has', () => {
    const tiles = `leveltilesize="${String(FIXTURE_FACTS.tileSize)}"`;
    for (const size of ['127', '0', '-510', '510.5', 'NaN', '9999999999', '']) {
      expect(problemOf(changed(tiles, `leveltilesize="${size}"`))).toEqual(['unexpected_tiles', 1]);
    }
    for (const size of ['0', '-1', '70000', '1e9', 'NaN', '']) {
      expect(problemOf(changed(BIG_LEVEL, `<level width="${size}"`))).toEqual([
        'unexpected_tiles',
        1,
      ]);
    }
    expect(problemOf(changed('overlap="1"', 'overlap="9"'))).toEqual(['unexpected_tiles', 1]);
    expect(problemOf(changed(BIG_LEVEL, '<level width="144"'))).toEqual(['unexpected_tiles', 1]);
    expect(problemOf(changed(/<input[^]*?<\/input>/, ''))).toEqual(['unexpected_tiles', 1]);
    expect(problemOf(changed(/<level[^>]*>\s*<level[^>]*>/, ''))).toEqual(['unexpected_tiles', 1]);
  });

  it('reads the largest level up to 4096 px, by its place among all levels', () => {
    const levels = '<level width="5200"/><level width="2600"/><level width="1300"/>';
    const [room] = parsePanoXml(changed(/<level[^>]*>\s*<level[^>]*>/, levels)).rooms;
    expect(room).toMatchObject({ faceSize: 2600, level: 1 });
    expect(problemOf(changed(/<level[^>]*>\s*<level[^>]*>/, '<level width="255"/>'))).toEqual([
      'unexpected_tiles',
      1,
    ]);
    expect(problemOf(changed(/<level[^>]*>\s*<level[^>]*>/, '<level width="5200"/>'))).toEqual([
      'unexpected_tiles',
      1,
    ]);
  });

  it('reads a huge title and keeps only what a name can be', () => {
    const [room] = parsePanoXml(changed('Living Room', 'x'.repeat(1_500_000))).rooms;
    expect(room?.title).toBe('x'.repeat(200));
  });

  it('never repeats the file in what it says', () => {
    for (const xml of [
      changed('id="node5"', 'id="secret-text"'),
      changed('pan="-30"', 'pan="secret-text"'),
      changed('tiles/node2/', 'secret-text/../'),
    ]) {
      expect(() => parsePanoXml(xml)).toThrow(/^pano\.xml refused: [a-z_0-9]+ \(room \d\)$/);
    }
  });
});

describe('roomFiles', () => {
  it('lists the tiles of the largest level by face, then column, then row', () => {
    const [room] = parsePanoXml(FIXTURE_XML).rooms;
    if (!room) throw new Error('The fixture has rooms.');
    const files = roomFiles(room);
    expect(files).toHaveLength(6 * 3 * 3);
    expect(files.slice(0, 4)).toEqual([
      'tiles/node2/cf_0/l_1/c_0/tile_0.jpg',
      'tiles/node2/cf_0/l_1/c_0/tile_1.jpg',
      'tiles/node2/cf_0/l_1/c_0/tile_2.jpg',
      'tiles/node2/cf_0/l_1/c_1/tile_0.jpg',
    ]);
    expect(files.at(-1)).toBe('tiles/node2/cf_5/l_1/c_2/tile_2.jpg');
    expect(new Set(files).size).toBe(files.length);
  });
});
