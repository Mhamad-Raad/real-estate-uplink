import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cameraJpeg, manyScanJpeg } from '../../../../tests/support/test-images.ts';
import { countJpegScans, MAX_JPEG_SCANS } from './jpeg-scans.ts';

const bytes = (...values: number[]) => Uint8Array.from(values);
const SCAN = [0xff, 0xda, 0, 2, 7, 7];

describe('countJpegScans', () => {
  it('counts the one scan of a camera photo and the few of a progressive one', async () => {
    const photo = await cameraJpeg(600, 400);
    expect(countJpegScans(photo)).toBe(1);
    const progressive = await sharp(photo).jpeg({ progressive: true, mozjpeg: true }).toBuffer();
    expect(countJpegScans(progressive)).toBeGreaterThan(2);
    expect(countJpegScans(progressive)).toBeLessThan(20);
  });

  it('stops counting just past the limit', () => {
    expect(countJpegScans(manyScanJpeg(64, MAX_JPEG_SCANS))).toBe(MAX_JPEG_SCANS);
    expect(countJpegScans(manyScanJpeg(64, 5000))).toBe(MAX_JPEG_SCANS + 1);
  });

  it('steps over segments, so a thumbnail inside one is not counted', () => {
    const inside = [0xff, 0xe1, 0, 2 + SCAN.length, ...SCAN];
    expect(countJpegScans(bytes(0xff, 0xd8, ...inside, ...SCAN, 0xff, 0xd9))).toBe(1);
  });

  it('finds scans after stuffed zeros, restarts, fill bytes and stray data', () => {
    const data = [0xff, 0x00, 3, 0xff, 0xd3, 9, 9, 0xff, 0xff];
    expect(countJpegScans(bytes(0xff, 0xd8, ...SCAN, ...data, ...SCAN, 1, 2, ...SCAN))).toBe(3);
  });

  it('counts nothing after the end of the image, and ends on a file cut anywhere', () => {
    const whole = bytes(0xff, 0xd8, ...SCAN, 0xff, 0xd9, ...SCAN);
    expect(countJpegScans(whole)).toBe(1);
    for (let length = 0; length < whole.length; length++) {
      expect(countJpegScans(whole.subarray(0, length))).toBeLessThanOrEqual(1);
    }
    expect(countJpegScans(bytes(0xff, 0xff, 0xff))).toBe(0);
  });
});
