import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

/** A small made-up Pano2VR export: 288 px faces cut into 128 px tiles with a 1 px overlap. */
export const FACE_SIZE = 288;
export const TILE_SIZE = 128;
const OVERLAP = 1;

/** One colour per face, in Pano2VR's order: front, right, back, left, up, down. */
export const FACE_COLOURS = [
  [200, 40, 40],
  [40, 200, 40],
  [40, 40, 200],
  [200, 200, 40],
  [40, 200, 200],
  [120, 120, 120],
] as const;
/** A logo in the middle of the bottom face, which the import must cover. */
export const LOGO_COLOUR = [255, 0, 255] as const;
/** Red rises and falls by this much per column, so a tile put one pixel off shows. */
const GRADIENT_STEP = 5;
const GRADIENT_PERIOD = 30;
/** The logo's radius on the bottom face: about 20° from straight down. */
const LOGO_RADIUS = 52;

const wave = (x: number) =>
  GRADIENT_STEP * (GRADIENT_PERIOD / 2 - Math.abs((x % GRADIENT_PERIOD) - GRADIENT_PERIOD / 2));

const facePixels = (face: number) => {
  const data = Buffer.alloc(FACE_SIZE * FACE_SIZE * 3);
  const [r, g, b] = FACE_COLOURS[face] ?? [0, 0, 0];
  for (let y = 0; y < FACE_SIZE; y++) {
    for (let x = 0; x < FACE_SIZE; x++) {
      const centre = Math.hypot(x + 0.5 - FACE_SIZE / 2, y + 0.5 - FACE_SIZE / 2);
      const isLogo = face === 5 && centre < LOGO_RADIUS;
      const colour = isLogo ? LOGO_COLOUR : [r - 40 + wave(x), g, b];
      data.set(colour, (y * FACE_SIZE + x) * 3);
    }
  }
  return data;
};

export const expectedFace = (face: number) => facePixels(face);

const writeTiles = async (folder: string, node: string) => {
  const count = Math.ceil(FACE_SIZE / TILE_SIZE);
  for (let face = 0; face < 6; face++) {
    const raw = { raw: { width: FACE_SIZE, height: FACE_SIZE, channels: 3 as const } };
    for (let col = 0; col < count; col++) {
      for (let row = 0; row < count; row++) {
        const dir = join(folder, 'tiles', node, `cf_${String(face)}`, 'l_1', `c_${String(col)}`);
        await mkdir(dir, { recursive: true });
        const span = (index: number) => {
          const start = Math.max(0, index * TILE_SIZE - OVERLAP);
          const end = Math.min(FACE_SIZE, (index + 1) * TILE_SIZE + OVERLAP);
          return { start, size: end - start };
        };
        const x = span(col);
        const y = span(row);
        await sharp(facePixels(face), raw)
          .extract({ left: x.start, top: y.start, width: x.size, height: y.size })
          // Lossless, so a misplaced tile shows exactly; sharp reads it whatever the file is called.
          .png()
          .toFile(join(dir, `tile_${String(row)}.jpg`));
      }
    }
  }
};

const panorama = (id: string, title: string, hotspots: string) => `
  <panorama id="${id}">
    <input overlap="${String(OVERLAP)}" leveltilesize="${String(TILE_SIZE)}" width="${String(FACE_SIZE)}" height="${String(FACE_SIZE)}"
      leveltileurl="tiles/${id}/cf_%c/l_%l/c_%x/tile_%y.jpg">
      <level width="${String(FACE_SIZE)}" height="${String(FACE_SIZE)}"/>
      <level width="${String(FACE_SIZE / 2)}" height="${String(FACE_SIZE / 2)}"/>
    </input>
    <view><start pan="-30" tilt="-10" fov="70"/></view>
    <userdata title="${title}" tags="Secret Studio" latitude="12.3456" longitude="65.4321" author="someone@example.com"/>
    <hotspots>${hotspots}</hotspots>
    <media><sound id="music"><source url="media/song.mp3"/></sound></media>
  </panorama>`;

export const FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<tour start="node2">
  ${panorama(
    'node2',
    'Living Room / غرفة المعيشة',
    `<hotspot url="{node5}" pan="90" tilt="-5" skinid="ht_node" title="Bedroom"/>
     <hotspot url="" pan="10" tilt="0" skinid="ht_info" description="Call +964 750 000 0000 or someone@example.com"/>
     <hotspot url="{node9}" pan="0" tilt="0" skinid="ht_node"/>
     <hotspot url="{node2}" pan="0" tilt="0" skinid="ht_node"/>`,
  )}
  ${panorama('node5', 'Bedroom / غرفة النوم', `<hotspot url="{node2}" pan="-90" tilt="-5" skinid="ht_node"/>`)}
</tour>`;

/** Writes the export to a new temporary folder and returns its path. */
export const writeFixtureExport = async () => {
  const folder = await mkdtemp(join(tmpdir(), 'pano2vr-'));
  await writeFile(join(folder, 'pano.xml'), FIXTURE_XML);
  await writeTiles(folder, 'node2');
  await writeTiles(folder, 'node5');
  return folder;
};
