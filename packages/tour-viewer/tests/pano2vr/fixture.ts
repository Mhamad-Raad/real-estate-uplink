import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FACE_COUNT, parsePanoXml, roomFiles, tilePlaces } from '@uplink/pano2vr';
import { FIXTURE_XML, fixtureFace, fixtureTile } from '@uplink/pano2vr/testing';
import sharp from 'sharp';

/** Writes the made-up export, or another one like it, to a new temporary folder; returns its path. */
export const writeFixtureExport = async (xml: string = FIXTURE_XML) => {
  const folder = await mkdtemp(join(tmpdir(), 'pano2vr-'));
  await writeFile(join(folder, 'pano.xml'), xml);
  const faces = Array.from({ length: FACE_COUNT }, (_, face) => fixtureFace(face));
  for (const room of parsePanoXml(xml).rooms) {
    const files = roomFiles(room);
    for (const [index, place] of tilePlaces(room).entries()) {
      const face = faces[place.face];
      if (!face) throw new Error('A cube has six faces.');
      const { data, width, height } = fixtureTile(face, place);
      const file = join(folder, files[index] ?? '');
      await mkdir(dirname(file), { recursive: true });
      // Lossless, so a misplaced tile shows exactly; sharp reads it whatever the file is called.
      await sharp(data, { raw: { width, height, channels: 3 } })
        .png()
        .toFile(file);
    }
  }
  return folder;
};
