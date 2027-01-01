import { encodeRoomPack } from '@uplink/contracts';
import { directionFromPano2vr } from '@uplink/pano2vr';
import { colourAt, FIXTURE_FACTS, LOGO_COLOUR } from '@uplink/pano2vr/testing';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { roomPack, roomPackWith, roomTiles } from '../../../../tests/support/room-packs.ts';
import {
  cameraJpeg,
  carriesMetadata,
  manyScanJpeg,
  plainPng,
} from '../../../../tests/support/test-images.ts';
import type { EncodedFile, RoomPackFacts } from '../application/ports.ts';
import { planPanorama } from '../domain/image-plan.ts';
import { MediaRejection } from '../domain/media-errors.ts';
import { createSharpImageProcessor } from './sharp-image-processor.ts';

const images = createSharpImageProcessor();

// Real stitching and encoding: a busy machine takes longer than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

const render = async (pack: Uint8Array, facts: RoomPackFacts = FIXTURE_FACTS) => {
  const written = new Map<string, EncodedFile>();
  await images.roomPack(pack, facts, (path, file) => {
    written.set(path, file);
    return Promise.resolve();
  });
  return written;
};

const refusalOf = async (pack: Uint8Array, facts?: RoomPackFacts) => {
  try {
    await render(pack, facts);
  } catch (error) {
    if (!(error instanceof MediaRejection)) throw error;
    return [error.failure, error.cause instanceof Error ? error.cause.message : ''];
  }
  return null;
};

describe('a room pack', () => {
  it('becomes the same files as an ordinary panorama, with no metadata', async () => {
    const ordinary = new Set<string>();
    const panorama = await cameraJpeg(4096, 2048);
    await images.panorama(panorama, planPanorama(4096, 2048), 10_000_000, (path) => {
      ordinary.add(path);
      return Promise.resolve();
    });
    const written = await render(await roomPack());
    expect([...written.keys()].sort()).toEqual([...ordinary].sort());
    for (const [path, width, height] of [
      ['base.jpg', 2048, 1024],
      ['low.jpg', 4096, 2048],
      ['tiles/0/7_3.jpg', 512, 512],
    ] as const) {
      const file = written.get(path);
      const meta = await sharp(file?.body).metadata();
      expect([meta.format, meta.width, meta.height], path).toEqual(['jpeg', width, height]);
      expect(file?.contentType).toBe('image/jpeg');
      expect(await carriesMetadata(file?.body ?? new Uint8Array())).toBe(false);
    }
  });

  it('shows each direction where the viewer looks for it, and covers the logo below', async () => {
    const written = await render(await roomPack());
    const { data } = await sharp(written.get('base.jpg')?.body)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (col: number, row: number) => {
      const at = (row * 2048 + col) * 3;
      return [...data.subarray(at, at + 3)];
    };
    /** The largest difference to the colour the room has at a Pano2VR view. */
    const differenceAt = (pan: number, tilt: number) => {
      const { yaw, pitch } = directionFromPano2vr({ pan, tilt });
      // Yaw 0 is the middle of the image.
      const col = Math.floor(((yaw / (2 * Math.PI) + 0.5) % 1) * 2048);
      const row = Math.min(1023, Math.floor((0.5 - pitch / Math.PI) * 1024));
      // Pano2VR's pan grows to the left, so x (to the right) shrinks as it grows.
      const [p, t] = [(pan * Math.PI) / 180, (tilt * Math.PI) / 180];
      const expected = colourAt(-Math.sin(p) * Math.cos(t), Math.sin(t), Math.cos(p) * Math.cos(t));
      const found = pixel(col, row);
      return Math.max(...expected.map((value, index) => Math.abs(value - (found[index] ?? 0))));
    };
    for (const pan of [0, 45, 90, 135, 180, -135, -90, -45, -30]) {
      for (const tilt of [-60, -45, -35, 0, 35, 45, 60, 89]) {
        expect(differenceAt(pan, tilt), `${String(pan)} ${String(tilt)}`).toBeLessThanOrEqual(6);
      }
    }
    const [red = 0] = pixel(1024, 1023);
    expect(LOGO_COLOUR[0] - red).toBeGreaterThan(100);
  });

  it('is refused when it is no pack, cut short, or has another number of tiles', async () => {
    const pack = await roomPack();
    expect(await refusalOf(await cameraJpeg(600, 400))).toEqual([
      'image_unreadable',
      'the room pack is damaged: not_a_pack',
    ]);
    expect(await refusalOf(pack.subarray(0, pack.byteLength - 1))).toEqual([
      'image_unreadable',
      'the room pack is damaged: cut_short',
    ]);
    expect(await refusalOf(pack, { ...FIXTURE_FACTS, faceSize: 600 })).toEqual([
      'image_unreadable',
      'the room pack is damaged: wrong_count',
    ]);
  });

  it('is refused when a tile is not a whole JPEG of the size its place needs', async () => {
    const png = await plainPng(130, 130);
    expect(await refusalOf(await roomPackWith(7, () => png))).toEqual([
      'image_unreadable',
      'a tile is not a JPEG',
    ]);
    const large = await cameraJpeg(4000, 4000);
    expect(await refusalOf(await roomPackWith(7, () => large))).toEqual([
      'image_unreadable',
      'a tile has another size than the room says',
    ]);
    const tiles = await roomTiles();
    const progressive = await sharp(tiles[7]).jpeg({ progressive: true }).toBuffer();
    expect(await refusalOf(await roomPackWith(7, () => progressive))).toEqual([
      'image_unreadable',
      'a tile is a progressive JPEG',
    ]);
    const cut = await roomPackWith(53, (tile) => tile.subarray(0, tile.byteLength / 2));
    expect((await refusalOf(cut))?.[0]).toBe('image_unreadable');
    const noise = await roomPackWith(0, () => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
    expect((await refusalOf(noise))?.[0]).toBe('image_unreadable');
  });

  it('is refused before decoding when a small tile has thousands of scans', async () => {
    // Each scan goes over the whole image again, in native code that nothing can stop.
    const facts = { faceSize: 4096, tileSize: 4096, overlap: 0 };
    const pack = encodeRoomPack(Array.from({ length: 6 }, () => manyScanJpeg(4096, 10_000)));
    expect(await refusalOf(pack, facts)).toEqual([
      'image_unreadable',
      'a tile is a progressive JPEG',
    ]);
  });

  it('lets a failed write through as it is, so the queue tries again', async () => {
    const work = images.roomPack(await roomPack(), FIXTURE_FACTS, () =>
      Promise.reject(new Error('storage is down')),
    );
    await expect(work).rejects.toThrow('storage is down');
  });

  it("is not disturbed by Node's own messages from the thread, as under `node --watch`", async () => {
    vi.stubEnv('WATCH_REPORT_DEPENDENCIES', '1');
    try {
      expect((await render(await roomPack())).size).toBeGreaterThan(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('ends as an error of this one job when the thread itself fails', async () => {
    // Faces this large cannot be made at all, as when the machine is out of memory.
    const facts = { faceSize: 2 ** 27, tileSize: 2 ** 27, overlap: 1 };
    const pack = encodeRoomPack((await roomTiles()).slice(0, 6));
    const failure: unknown = await render(pack, facts).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(MediaRejection);
  });
});
