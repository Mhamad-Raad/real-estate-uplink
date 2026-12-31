/**
 * Decoding a JPEG goes over the whole image once for every scan in it. Cameras and encoders write 1
 * to about 12; a file of a few kilobytes can hold thousands and keep a processor busy for minutes.
 */
export const MAX_JPEG_SCANS = 100;

const START_OF_IMAGE = 0xd8;
const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
const FILL = 0xff;

/** Markers without a length: a stuffed zero inside a scan, TEM and the restart markers. */
const isBare = (marker: number) =>
  marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= START_OF_IMAGE);

/**
 * How many scans a decoder would find, up to one more than `limit`. Reads only the markers, the way
 * decoders do: other segments are stepped over by their length, so a thumbnail inside one is not
 * counted, and everything else up to the next marker is image data.
 */
export const countJpegScans = (bytes: Uint8Array, limit = MAX_JPEG_SCANS): number => {
  let scans = 0;
  let at = bytes.indexOf(FILL);
  while (at !== -1 && scans <= limit) {
    while (bytes[at] === FILL) at += 1;
    const marker = bytes[at];
    if (marker === undefined || marker === END_OF_IMAGE) return scans;
    at += 1;
    if (!isBare(marker)) {
      if (marker === START_OF_SCAN) scans += 1;
      at += ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);
    }
    at = bytes.indexOf(FILL, at);
  }
  return scans;
};
