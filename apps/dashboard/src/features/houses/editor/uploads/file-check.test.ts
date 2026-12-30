import { describe, expect, it } from 'vitest';
import { checkFile } from './file-check';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const fileOf = (bytes: readonly number[] | string, name = 'a.jpg', type = '') =>
  new File([typeof bytes === 'string' ? bytes : Uint8Array.from(bytes)], name, { type });

describe('checkFile', () => {
  it.each([
    ['a JPEG', fileOf(JPEG), 'photo', 'image/jpeg'],
    ['a PNG named .jpg', fileOf(PNG, 'a.jpg', 'image/jpeg'), 'photo', 'image/png'],
    ['a WebP', fileOf('RIFF1234WEBPVP8 '), 'photo', 'image/webp'],
    ['a PDF agreement', fileOf('%PDF-1.7'), 'document', 'application/pdf'],
  ] as const)('takes %s by its first bytes', async (_, file, kind, contentType) => {
    expect(await checkFile(file, kind)).toEqual({ contentType });
  });

  it.each([
    ['an empty file', fileOf(''), 'photo', 'empty'],
    ['an iPhone HEIC', fileOf('0000ftypheic', 'a.heic', 'image/heic'), 'photo', 'type_not_allowed'],
    ['text named .jpg', fileOf('hello', 'a.jpg', 'image/jpeg'), 'photo', 'type_not_allowed'],
    ['a PDF as a photo', fileOf('%PDF-1.7'), 'photo', 'type_not_allowed'],
    ['a WebP as the agreement', fileOf('RIFF1234WEBP'), 'document', 'type_not_allowed'],
  ] as const)('refuses %s', async (_, file, kind, problem) => {
    expect(await checkFile(file, kind)).toEqual({ problem });
  });

  it('refuses a file over the limit without reading it', async () => {
    const file = fileOf(JPEG);
    Object.defineProperty(file, 'size', { value: 40 * 1024 * 1024 + 1 });
    expect(await checkFile(file, 'photo')).toEqual({ problem: 'file_too_large' });
  });

  it('says when a file cannot be read, such as one deleted since it was picked', async () => {
    const file = fileOf(JPEG);
    file.slice = () => {
      throw new DOMException('gone', 'NotFoundError');
    };
    expect(await checkFile(file, 'photo')).toEqual({ problem: 'unreadable' });
  });
});
