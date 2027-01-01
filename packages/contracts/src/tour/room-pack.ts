/**
 * The room pack: the tile files of one 360° room joined into one file, so a tour of thousands of
 * small files goes up as one upload per room. Nothing in it is compressed or named; the order and
 * the number of files come from the API's own list (`tourImportPlanSchema`).
 *
 * Layout: `UPLROOM1`, the number of files as uint32, then for each file its length as uint32 and
 * its bytes. Numbers are big endian.
 */
export const ROOM_PACK_MAGIC = 'UPLROOM1';
export const ROOM_PACK_CONTENT_TYPE = 'application/vnd.uplink.room-pack';
export const ROOM_PACK_MAX_BYTES = 80 * 1024 * 1024;
/** Six faces of 8192 px in tiles of 256 px. */
export const ROOM_PACK_MAX_FILES = 6 * 32 * 32;

// The magic is ASCII: one byte a letter.
const MAGIC_BYTES = Array.from(ROOM_PACK_MAGIC, (letter) => letter.charCodeAt(0));
const NUMBER_BYTES = 4;
const HEADER_BYTES = ROOM_PACK_MAGIC.length + NUMBER_BYTES;

/** The size of the pack for files of these sizes, known before any of them is read. */
export const roomPackBytes = (fileSizes: readonly number[]) =>
  fileSizes.reduce((total, size) => total + NUMBER_BYTES + size, HEADER_BYTES);

/** Joins the files of a room, in the order the API listed them. */
export const encodeRoomPack = (files: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const size = roomPackBytes(files.map(({ byteLength }) => byteLength));
  if (files.length < 1 || files.length > ROOM_PACK_MAX_FILES) {
    throw new RangeError(`A room pack holds 1 to ${String(ROOM_PACK_MAX_FILES)} files.`);
  }
  if (files.some(({ byteLength }) => byteLength === 0)) {
    throw new RangeError('A room pack holds no empty file.');
  }
  if (size > ROOM_PACK_MAX_BYTES) throw new RangeError('The room pack is too large.');
  const pack = new Uint8Array(size);
  const view = new DataView(pack.buffer);
  pack.set(MAGIC_BYTES);
  view.setUint32(ROOM_PACK_MAGIC.length, files.length);
  let offset = HEADER_BYTES;
  for (const file of files) {
    view.setUint32(offset, file.byteLength);
    pack.set(file, offset + NUMBER_BYTES);
    offset += NUMBER_BYTES + file.byteLength;
  }
  return pack;
};

export type RoomPackProblem =
  | 'not_a_pack'
  | 'too_large'
  /** Not the number of files the room has. */
  | 'wrong_count'
  | 'empty_file'
  /** A file, or its length, runs past the end of the pack. */
  | 'cut_short'
  | 'extra_bytes';

export type RoomPackResult =
  | { readonly ok: true; readonly files: readonly Uint8Array[] }
  | { readonly ok: false; readonly problem: RoomPackProblem };

const refused = (problem: RoomPackProblem): RoomPackResult => ({ ok: false, problem });

/** Whether the bytes start as a room pack does. */
export const isRoomPack = (bytes: Uint8Array) =>
  MAGIC_BYTES.every((value, index) => bytes[index] === value);

/**
 * Splits a pack into its files, without copying them: each is a view on `pack`. `fileCount` is what
 * the API expects of the room; every length is checked against the end before it is used. What the
 * files hold is not checked here.
 */
export const decodeRoomPack = (pack: Uint8Array, fileCount: number): RoomPackResult => {
  if (pack.byteLength > ROOM_PACK_MAX_BYTES) return refused('too_large');
  if (!isRoomPack(pack)) return refused('not_a_pack');
  if (pack.byteLength < HEADER_BYTES) return refused('cut_short');
  const view = new DataView(pack.buffer, pack.byteOffset, pack.byteLength);
  const count = view.getUint32(ROOM_PACK_MAGIC.length);
  if (count !== fileCount || count < 1 || count > ROOM_PACK_MAX_FILES)
    return refused('wrong_count');
  const files: Uint8Array[] = [];
  let offset = HEADER_BYTES;
  while (files.length < count) {
    if (pack.byteLength - offset < NUMBER_BYTES) return refused('cut_short');
    const length = view.getUint32(offset);
    offset += NUMBER_BYTES;
    if (length === 0) return refused('empty_file');
    if (length > pack.byteLength - offset) return refused('cut_short');
    files.push(pack.subarray(offset, offset + length));
    offset += length;
  }
  return offset === pack.byteLength ? { ok: true, files } : refused('extra_bytes');
};
