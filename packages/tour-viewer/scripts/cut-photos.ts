/**
 * Cuts normal photos for a house's gallery out of the panoramas of an imported tour:
 *
 *   pnpm --filter @uplink/tour-viewer cut-photos <tour folder> \
 *     --view room-3:40:-5:80 --view room-7:-120:-8:75 …
 *
 * Each view is `<scene id>:<yaw>:<pitch>:<field of view>` in degrees, yaw to the right of the
 * panorama's middle as in the viewer. Writes `photos/photo-<n>.jpg` (1600 × 1067) and
 * `photos/photos.json`, which the private samples read.
 */
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { assertOutsideRepo } from '@uplink/contracts/samples/outside-repo';
import sharp from 'sharp';
import { roomFolder } from './pano2vr/import-tour.ts';
import { equirectToFlat } from './pano2vr/projection.ts';
import { JPEG } from './tile-cutter.ts';

const WIDTH = 1600;
const HEIGHT = 1067;
const MAX_PHOTOS = 20;
const VIEW = /^([a-z0-9][a-z0-9-]*):(-?\d+(?:\.\d+)?):(-?\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

const parseView = (text: string) => {
  const match = VIEW.exec(text);
  if (!match) throw new Error(`"${text}" is not <scene id>:<yaw>:<pitch>:<fov>.`);
  const [, sceneId = '', yaw = '', pitch = '', fov = ''] = match;
  const field = Number(fov);
  if (field < 30 || field > 110)
    throw new Error(`The field of view of "${text}" is not 30 to 110.`);
  return {
    sceneId,
    yaw: toRadians(Number(yaw)),
    pitch: toRadians(Math.max(-60, Math.min(60, Number(pitch)))),
    fov: toRadians(field),
  };
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { view: { type: 'string', multiple: true, default: [] } },
});
const [folder] = positionals.map((path) => resolve(path));
if (folder === undefined || values.view.length === 0) {
  throw new Error('Usage: cut-photos <tour folder> --view <scene id>:<yaw>:<pitch>:<fov> …');
}
assertOutsideRepo(folder, import.meta.dirname);
if (values.view.length > MAX_PHOTOS) throw new Error(`Cut at most ${String(MAX_PHOTOS)} photos.`);
const views = values.view.map(parseView);
const panoramaOf = (sceneId: string) => join(roomFolder(folder, sceneId), 'panorama.jpg');
// Every panorama is checked before the old photos are removed.
await Promise.all(views.map(({ sceneId }) => access(panoramaOf(sceneId))));
const photosDir = join(folder, 'photos');
await rm(photosDir, { recursive: true, force: true });
await mkdir(photosDir, { recursive: true });

const photos = [];
for (const [index, view] of views.entries()) {
  const { data, info } = await sharp(panoramaOf(view.sceneId))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const flat = equirectToFlat(
    { width: info.width, height: info.height, data },
    { ...view, width: WIDTH, height: HEIGHT },
  );
  const file = `photo-${String(index + 1)}.jpg`;
  await sharp(flat.data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    .jpeg(JPEG)
    .toFile(join(photosDir, file));
  photos.push({ file, width: WIDTH, height: HEIGHT });
  console.log(`${file}: ${view.sceneId}`);
}
await writeFile(join(photosDir, 'photos.json'), `${JSON.stringify({ photos }, null, 2)}\n`);
