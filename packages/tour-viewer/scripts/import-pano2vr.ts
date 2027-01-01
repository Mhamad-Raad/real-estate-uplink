/**
 * Turns a Pano2VR export into a tour folder for local samples:
 *
 *   pnpm --filter @uplink/tour-viewer import-pano2vr <export folder> <output folder>
 *     [--media-url http://127.0.0.1:8790/private/house-1] [--names names.json]
 *     [--nadir 15] [--feather 3]
 *
 * `--names` is a JSON object from Pano2VR room id (`node3`) to an English name, for rooms whose
 * title is not a name. `--nadir` covers that many degrees around straight down (0 to keep it).
 * Write the output outside the repo: tours from clients are never committed.
 */
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { assertOutsideRepo } from '@uplink/contracts/samples/outside-repo';
import { FLOOR_PATCH } from '@uplink/pano2vr/images';
import { importPano2vr } from './pano2vr/import-tour.ts';
import { TEST_TOUR_PORT } from './test-tour-layout.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'media-url': { type: 'string' },
    names: { type: 'string' },
    nadir: { type: 'string', default: String(FLOOR_PATCH.radius) },
    feather: { type: 'string', default: String(FLOOR_PATCH.feather) },
  },
});

const [exportDir, outDir] = positionals.map((path) => resolve(path));
if (exportDir === undefined || outDir === undefined) {
  throw new Error('Usage: import-pano2vr <export folder> <output folder> [options]');
}
assertOutsideRepo(outDir, import.meta.dirname);
if (`${outDir}/`.startsWith(`${exportDir}/`) || `${exportDir}/`.startsWith(`${outDir}/`)) {
  throw new Error('Keep the output folder apart from the export folder.');
}

const degrees = (value: string, name: string) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 41) {
    throw new Error(`--${name} takes degrees from 0 to 41.`);
  }
  return parsed;
};

const readNames = async (file: string): Promise<Map<string, string>> => {
  const parsed: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('--names takes a JSON object from room id to name.');
  }
  const entries = Object.entries(parsed);
  if (!entries.every(([, name]) => typeof name === 'string')) {
    throw new Error('Every name in --names is text.');
  }
  return new Map(entries.map(([id, name]) => [id, String(name)]));
};

const names = values.names === undefined ? undefined : await readNames(values.names);

const mediaUrl =
  values['media-url'] ?? `http://127.0.0.1:${String(TEST_TOUR_PORT)}/private/${basename(outDir)}`;

const tour = await importPano2vr(exportDir, outDir, {
  mediaUrl,
  ...(names && { names }),
  nadir: { radius: degrees(values.nadir, 'nadir'), feather: degrees(values.feather, 'feather') },
  log: (line) => {
    console.log(line);
  },
});
console.log(`Done: ${String(tour.scenes.length)} rooms in ${outDir}`);
