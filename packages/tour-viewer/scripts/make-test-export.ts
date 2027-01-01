/**
 * Makes a made-up Pano2VR export to try the import with, outside the repo:
 *
 *   pnpm --filter @uplink/tour-viewer test-export <new folder> [--rooms 25]
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { TOUR_LIMITS } from '@uplink/contracts';
import { assertOutsideRepo } from '@uplink/contracts/samples/outside-repo';
import { writeTestExport } from './pano2vr/test-export.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { rooms: { type: 'string', default: '25' } },
});
const [folder] = positionals;
const rooms = Number(values.rooms);
if (folder === undefined || !Number.isInteger(rooms) || rooms < 1 || rooms > TOUR_LIMITS.scenes) {
  throw new Error(
    `Usage: test-export <new folder> [--rooms 1 to ${String(TOUR_LIMITS.scenes)}, 25 if not given]`,
  );
}
assertOutsideRepo(resolve(folder), import.meta.dirname);
await writeTestExport(resolve(folder), rooms);
process.stdout.write(`${String(rooms)} rooms in ${resolve(folder)}\n`);
