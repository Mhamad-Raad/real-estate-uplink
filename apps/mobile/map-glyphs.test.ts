import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FONTS } from '@uplink/map-style';
import { writeGlyphs } from './map-glyphs.config';

let folder = '';
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'map-glyphs-'));
  await writeGlyphs(__dirname, folder);
});
afterAll(() => rm(folder, { recursive: true, force: true }));

it.each([...FONTS.regular, ...FONTS.bold])(
  'puts a file for every letter range of %s in the app, as the map cannot do without one',
  async (font) => {
    const files = await readdir(join(folder, font));
    expect(files).toHaveLength(256);
    expect(files).toEqual(expect.arrayContaining(['0-255.pbf', '65280-65535.pbf']));
    const sizeOf = async (name: string) => (await readFile(join(folder, font, name))).length;
    await expect(sizeOf('64256-64511.pbf')).resolves.toBeGreaterThan(10_000);
    await expect(sizeOf('19968-20223.pbf')).resolves.toBe(2);
  },
);

it('ships the font licence with the files', async () => {
  await expect(readFile(join(folder, 'LICENSE'), 'utf8')).resolves.toContain(
    'SIL OPEN FONT LICENSE',
  );
});
