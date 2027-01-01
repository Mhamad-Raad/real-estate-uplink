import { FIXTURE_XML } from '@uplink/pano2vr/testing';

export { FIXTURE_XML };

/** The tiles of a room of the made-up export, in the order the API lists them. */
export const tilePaths = (node: string) =>
  Array.from({ length: 6 * 3 * 3 }, (_, index) => {
    const face = Math.floor(index / 9);
    const col = Math.floor((index % 9) / 3);
    return `tiles/${node}/cf_${String(face)}/l_1/c_${String(col)}/tile_${String(index % 3)}.jpg`;
  });

/** Files of the export nobody may read, beside the ones that are asked for. */
const NOT_OURS = ['index.html', 'pano2vr_player.js', 'media/song.mp3', 'images/logo.png'];

/** A file as the browser gives it from a picked folder. */
export const fileAt = (path: string, content: string) => {
  const file = new File([content], path.split('/').at(-1) ?? path);
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
};

/** A picked export: `base` is the folder in the window, or one with the export inside it. */
export const pickedExport = (base = 'output', xml = FIXTURE_XML) => [
  fileAt(`${base}/pano.xml`, xml),
  ...NOT_OURS.map((path) => fileAt(`${base}/${path}`, 'not ours')),
  ...['node2', 'node5'].flatMap((node) =>
    tilePaths(node).map((path) => fileAt(`${base}/${path}`, path)),
  ),
];
