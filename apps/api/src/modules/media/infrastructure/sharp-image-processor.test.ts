import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import {
  cameraJpeg,
  carriesMetadata,
  manyScanJpeg,
  plainPng,
} from '../../../../tests/support/test-images.ts';
import type { EncodedFile } from '../application/ports.ts';
import { planPanorama } from '../domain/image-plan.ts';
import { MediaRejection } from '../domain/media-errors.ts';
import { createSharpImageProcessor } from './sharp-image-processor.ts';

const images = createSharpImageProcessor();
const LIMIT = 120_000_000;

// Real encoding of rooms: a busy machine takes longer than the default five seconds.
vi.setConfig({ testTimeout: 30_000 });

const failureOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    if (error instanceof MediaRejection) return error.failure;
    throw error;
  }
  return null;
};

describe('the sharp image processor', () => {
  it('reads the size the photo is shown at, upright', async () => {
    expect(await images.inspect(await cameraJpeg(600, 400))).toEqual({
      width: 600,
      height: 400,
    });
    // Turned by the camera: shown 400 wide.
    expect(await images.inspect(await cameraJpeg(600, 400, 6))).toEqual({
      width: 400,
      height: 600,
    });
  });

  it('writes every format at every width, with no metadata left', async () => {
    const source = await cameraJpeg(1000, 750);
    expect(await carriesMetadata(source)).toBe(true);
    const { outputs, placeholder } = await images.photo(source, [480, 960, 1000], LIMIT);
    expect(outputs.map(({ width, format }) => `${String(width)}.${format}`)).toEqual([
      '480.avif',
      '480.webp',
      '480.jpeg',
      '960.avif',
      '960.webp',
      '960.jpeg',
      '1000.avif',
      '1000.webp',
      '1000.jpeg',
    ]);
    for (const output of outputs) {
      const meta = await sharp(output.body).metadata();
      expect(meta.width, `${String(output.width)}.${output.format}`).toBe(output.width);
      expect(meta.format).toBe(output.format === 'avif' ? 'heif' : output.format);
      expect(await carriesMetadata(output.body)).toBe(false);
    }
    expect(placeholder).toMatch(/^[A-Za-z0-9+/=]{1,64}$/);
  });

  it('turns a turned photo upright before encoding it', async () => {
    const { outputs } = await images.photo(await cameraJpeg(600, 400, 6), [400], LIMIT);
    const jpeg = outputs.find((output) => output.format === 'jpeg');
    const meta = await sharp(jpeg?.body).metadata();
    expect([meta.width, meta.height, meta.orientation]).toEqual([400, 600, undefined]);
  });

  it('refuses bytes that are not an image, and an image over the pixel limit', async () => {
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
    expect(await failureOf(images.inspect(broken))).toBe('image_unreadable');
    expect(await failureOf(images.photo(broken, [480], LIMIT))).toBe('image_unreadable');
    // The header alone is read for the size, whatever its pixel count; decoding keeps the limit.
    expect(await images.inspect(await plainPng(200, 200))).toEqual({ width: 200, height: 200 });
    expect(await failureOf(images.photo(await plainPng(200, 200), [100], 100))).toBe(
      'image_unreadable',
    );
  });

  it('refuses a JPEG with thousands of scans before decoding it, whatever it is for', async () => {
    const endless = manyScanJpeg(4096, 20_000);
    expect(await failureOf(images.photo(endless, [480], LIMIT))).toBe('image_unreadable');
    expect(await failureOf(images.documentImage(endless, LIMIT))).toBe('image_unreadable');
    const write = () => Promise.resolve();
    const plan = planPanorama(4096, 2048);
    expect(await failureOf(images.panorama(endless, plan, LIMIT, write))).toBe('image_unreadable');
  });

  it('takes an ordinary progressive photo', async () => {
    const photo = await sharp(await cameraJpeg(600, 400))
      .jpeg({ progressive: true })
      .toBuffer();
    expect((await images.photo(photo, [480], LIMIT)).outputs).toHaveLength(3);
  });

  it('cuts a room into the base, the low version and 512 px tiles', async () => {
    const source = await cameraJpeg(4096, 2048);
    const written = new Map<string, EncodedFile>();
    await images.panorama(source, planPanorama(4096, 2048), LIMIT, (path, file) => {
      written.set(path, file);
      return Promise.resolve();
    });
    expect(written.size).toBe(2 + 8 * 4);
    for (const [path, width, height] of [
      ['base.jpg', 2048, 1024],
      ['low.jpg', 4096, 2048],
      ['tiles/0/7_3.jpg', 512, 512],
    ] as const) {
      const file = written.get(path);
      const meta = await sharp(file?.body).metadata();
      expect([meta.width, meta.height], path).toEqual([width, height]);
      expect(await carriesMetadata(file?.body ?? new Uint8Array())).toBe(false);
    }
  });

  it('refuses a broken file with the reason, but lets an encoding error through', async () => {
    const whole = await cameraJpeg(600, 400);
    const cut = whole.subarray(0, Math.floor(whole.byteLength / 2));
    const refusal: unknown = await images.photo(cut, [480], LIMIT).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(MediaRejection);
    expect((refusal as MediaRejection).cause).toBeInstanceOf(Error);
    // Readable, but WebP cannot hold it: not the file's fault, so the queue decides.
    const tall = await plainPng(100, 17_000);
    const failure: unknown = await images
      .photo(tall, [100], LIMIT)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(MediaRejection);
  });

  it('lets a failed write through as it is, so the queue retries it', async () => {
    const source = await cameraJpeg(4096, 2048);
    const work = images.panorama(source, planPanorama(4096, 2048), LIMIT, () =>
      Promise.reject(new Error('storage is down')),
    );
    await expect(work).rejects.toThrow('storage is down');
  });

  it('re-encodes a scanned agreement to JPEG with no metadata', async () => {
    const scan = await images.documentImage(await cameraJpeg(800, 1100), LIMIT);
    expect(scan.contentType).toBe('image/jpeg');
    expect(await carriesMetadata(scan.body)).toBe(false);
    const png = await images.documentImage(await plainPng(300, 400), LIMIT);
    expect((await sharp(png.body).metadata()).format).toBe('jpeg');
  });
});
