const POINT = 1;
const SRID_FLAG = 0x20000000;
const Z_OR_M_FLAGS = 0xc0000000;
const TYPE_MASK = 0xffff;

/** Reads a 2D point from the hex EWKB that PostgreSQL returns for a PostGIS column. */
export const parsePointHex = (hex: string) => {
  const bytes = Buffer.from(hex, 'hex');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = view.getUint8(0) === 1;
  const type = view.getUint32(1, little);
  if ((type & TYPE_MASK) !== POINT || (type & Z_OR_M_FLAGS) !== 0) {
    throw new Error('Expected a 2D point geometry');
  }
  const offset = type & SRID_FLAG ? 9 : 5;
  if (bytes.byteLength !== offset + 16) throw new Error('Point geometry has the wrong length');
  return { lng: view.getFloat64(offset, little), lat: view.getFloat64(offset + 8, little) };
};
