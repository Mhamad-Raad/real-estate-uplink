import { FIXTURE_FACTS } from '@uplink/pano2vr/testing';
import { describe, expect, it } from 'vitest';
import { mediaOf } from '../../../../tests/support/media-fixtures.ts';
import { inMemoryMedia } from '../../../../tests/support/media-use-cases.ts';
import { renderRoomPack } from './render-media.ts';

const RAW = { bytes: new TextEncoder().encode('pack'), sha256: 'a'.repeat(64) };

describe('renderRoomPack', () => {
  it('answers what an ordinary panorama does, under content-hashed public keys', async () => {
    const env = inMemoryMedia();
    const media = mediaOf({ kind: 'panorama' });
    const facts = { ...FIXTURE_FACTS, faceSize: 2000 };
    const changes = await renderRoomPack(env, media, RAW, facts);
    const folder = `public/media/${media.id}/${'a'.repeat(16)}`;
    expect(changes).toEqual({
      width: 8192,
      height: 4096,
      checksum: RAW.sha256,
      placeholder: null,
      variants: [
        { width: 2048, key: `${folder}/base.jpg` },
        { width: 4096, key: `${folder}/low.jpg` },
      ],
      tiles: {
        folderKey: `${folder}/tiles`,
        levels: [
          { width: 4096, cols: 8, rows: 4 },
          { width: 8192, cols: 16, rows: 8 },
        ],
      },
      documentKey: null,
    });
    expect([...env.files.publicObjects.keys()]).toContain(`${folder}/tiles/1/0_0.jpg`);
  });

  it('has the one tile level that small faces are rendered to', async () => {
    const changes = await renderRoomPack(inMemoryMedia(), mediaOf({}), RAW, FIXTURE_FACTS);
    expect(changes).toMatchObject({
      width: 4096,
      height: 2048,
      tiles: { levels: [{ width: 4096, cols: 8, rows: 4 }] },
    });
  });
});
