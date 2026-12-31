import { describe, expect, it } from 'vitest';
import { detectContentType, ensureRealType } from './file-type.ts';
import { ROOM_PACK_TYPE } from './media.ts';
import { MediaRejection } from './media-errors.ts';

const bytes = (...values: (number | string)[]) =>
  Uint8Array.from(
    values.flatMap((value) =>
      typeof value === 'string' ? [...new TextEncoder().encode(value)] : [value],
    ),
  );

const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const PNG = bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d);
const WEBP = bytes('RIFF', 0x10, 0, 0, 0, 'WEBPVP8 ');
const PDF = bytes('%PDF-1.7\n');

const PACK = bytes('UPLROOM1', 0, 0, 0, 1);

const failureOf = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    if (error instanceof MediaRejection) return error.failure;
    throw error;
  }
  return null;
};

describe('file types', () => {
  it('know each type by its first bytes', () => {
    expect(detectContentType(JPEG)).toBe('image/jpeg');
    expect(detectContentType(PNG)).toBe('image/png');
    expect(detectContentType(WEBP)).toBe('image/webp');
    expect(detectContentType(PDF)).toBe('application/pdf');
    expect(detectContentType(PACK)).toBe(ROOM_PACK_TYPE);
  });

  it('take a room pack only for a room that said it was one', () => {
    expect(failureOf(() => ensureRealType(PACK, ROOM_PACK_TYPE, 'panorama'))).toBeNull();
    expect(failureOf(() => ensureRealType(PACK, 'image/jpeg', 'panorama'))).toBe(
      'type_not_allowed',
    );
    expect(failureOf(() => ensureRealType(PACK, ROOM_PACK_TYPE, 'photo'))).toBe('type_not_allowed');
  });

  it('know nothing else', () => {
    expect(detectContentType(bytes('GIF89a'))).toBeNull();
    expect(detectContentType(bytes('RIFF', 0, 0, 0, 0, 'AVI '))).toBeNull();
    expect(detectContentType(bytes('<svg'))).toBeNull();
    expect(detectContentType(new Uint8Array())).toBeNull();
  });

  it('refuse a file that is not what it said it was', () => {
    expect(failureOf(() => ensureRealType(PNG, 'image/jpeg', 'photo'))).toBe('type_not_allowed');
    expect(failureOf(() => ensureRealType(bytes('<html>'), 'image/jpeg', 'photo'))).toBe(
      'type_not_allowed',
    );
    expect(failureOf(() => ensureRealType(JPEG, 'image/jpeg', 'photo'))).toBeNull();
  });

  it('refuse a type the kind does not take, even when it is honest', () => {
    expect(failureOf(() => ensureRealType(PDF, 'application/pdf', 'photo'))).toBe(
      'type_not_allowed',
    );
    expect(failureOf(() => ensureRealType(WEBP, 'image/webp', 'document'))).toBe(
      'type_not_allowed',
    );
    expect(failureOf(() => ensureRealType(PDF, 'application/pdf', 'document'))).toBeNull();
  });
});
