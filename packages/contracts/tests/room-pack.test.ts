import { describe, expect, it } from 'vitest';
import {
  ROOM_PACK_MAGIC,
  ROOM_PACK_MAX_BYTES,
  ROOM_PACK_MAX_FILES,
  decodeRoomPack,
  encodeRoomPack,
  roomPackBytes,
} from '../src/index.ts';

const FILES = [Uint8Array.of(1, 2, 3), Uint8Array.of(4), Uint8Array.of(5, 6)];

const header = (count: number) => {
  const bytes = new Uint8Array(ROOM_PACK_MAGIC.length + 4);
  bytes.set(new TextEncoder().encode(ROOM_PACK_MAGIC));
  new DataView(bytes.buffer).setUint32(ROOM_PACK_MAGIC.length, count);
  return bytes;
};

const joined = (...parts: readonly (Uint8Array | readonly number[])[]) =>
  Uint8Array.from(parts.flatMap((part) => [...part]));

const problemOf = (pack: Uint8Array, count: number) => {
  const result = decodeRoomPack(pack, count);
  return result.ok ? 'none' : result.problem;
};

describe('room pack', () => {
  it('gives back the files in their order', () => {
    const result = decodeRoomPack(encodeRoomPack(FILES), FILES.length);
    expect(result).toEqual({ ok: true, files: FILES });
  });

  it('is laid out as the magic, a count, and each length before its bytes, big endian', () => {
    const pack = encodeRoomPack([Uint8Array.of(9, 8)]);
    expect([...pack]).toEqual([...header(1), 0, 0, 0, 2, 9, 8]);
    expect(pack.byteLength).toBe(roomPackBytes([2]));
  });

  it('reads a pack that is a view into a larger buffer', () => {
    const pack = encodeRoomPack(FILES);
    const outer = joined([7, 7, 7], pack, [7]);
    const result = decodeRoomPack(outer.subarray(3, 3 + pack.byteLength), FILES.length);
    expect(result).toEqual({ ok: true, files: FILES });
  });

  it('refuses anything that is not a pack', () => {
    expect(problemOf(new Uint8Array(), 1)).toBe('not_a_pack');
    expect(problemOf(joined([0x50, 0x4b, 3, 4], new Uint8Array(40)), 1)).toBe('not_a_pack');
    expect(problemOf(header(1).subarray(0, 10), 1)).toBe('cut_short');
  });

  it('refuses another number of files than the room has', () => {
    const pack = encodeRoomPack(FILES);
    expect(problemOf(pack, 2)).toBe('wrong_count');
    expect(problemOf(pack, 4)).toBe('wrong_count');
    expect(problemOf(header(0), 0)).toBe('wrong_count');
    const tooMany = ROOM_PACK_MAX_FILES + 1;
    expect(problemOf(header(tooMany), tooMany)).toBe('wrong_count');
  });

  it('never reads past the end, whatever a length says', () => {
    expect(problemOf(header(1), 1)).toBe('cut_short');
    expect(problemOf(joined(header(1), [0, 0, 0]), 1)).toBe('cut_short');
    expect(problemOf(joined(header(1), [0, 0, 0, 2, 9]), 1)).toBe('cut_short');
    expect(problemOf(joined(header(1), [255, 255, 255, 255, 9]), 1)).toBe('cut_short');
    expect(problemOf(joined(header(2), [0, 0, 0, 1, 9]), 2)).toBe('cut_short');
  });

  it('refuses an empty file and bytes after the last one', () => {
    expect(problemOf(joined(header(1), [0, 0, 0, 0]), 1)).toBe('empty_file');
    expect(problemOf(joined(encodeRoomPack(FILES), [0]), FILES.length)).toBe('extra_bytes');
  });

  it('refuses a pack over the largest size, to make and to read', () => {
    expect(problemOf(new Uint8Array(ROOM_PACK_MAX_BYTES + 1), 1)).toBe('too_large');
    expect(() => encodeRoomPack([new Uint8Array(ROOM_PACK_MAX_BYTES)])).toThrow(RangeError);
  });

  it('is not made of nothing, of an empty file or of too many files', () => {
    expect(() => encodeRoomPack([])).toThrow(RangeError);
    expect(() => encodeRoomPack([new Uint8Array()])).toThrow(RangeError);
    const many = Array.from({ length: ROOM_PACK_MAX_FILES + 1 }, () => Uint8Array.of(1));
    expect(() => encodeRoomPack(many)).toThrow(RangeError);
  });
});
