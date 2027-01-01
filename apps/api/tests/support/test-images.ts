import sharp from 'sharp';

/** Where the test photos claim they were taken (Slemani), and the camera's own note. */
export const GPS_NOTE = 'uplink-test-camera';

/**
 * A small JPEG straight from a "camera": a gradient so the encoders have work, an EXIF block with
 * the camera note, and a GPS position. `orientation` 6 means the camera was turned 90°.
 */
export const cameraJpeg = async (width: number, height: number, orientation = 1) =>
  sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 120, b: 200 } },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg width="${String(width)}" height="${String(height)}"><rect width="${String(width / 2)}" height="${String(height)}" fill="#e0a030"/></svg>`,
        ),
      },
    ])
    .jpeg({ quality: 90 })
    .withMetadata({ orientation })
    .withExifMerge({
      IFD0: { Make: GPS_NOTE, Model: GPS_NOTE },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '35/1 33/1 41/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '45/1 26/1 13/1',
      },
    })
    .toBuffer();

export const plainPng = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: '#336699' } })
    .png()
    .toBuffer();

/** Whether the file still holds EXIF, XMP, IPTC or the camera note anywhere in its bytes. */
export const carriesMetadata = async (bytes: Uint8Array) => {
  const meta = await sharp(bytes).metadata();
  const leaked = Buffer.from(bytes).includes(GPS_NOTE);
  return meta.exif !== undefined || meta.xmp !== undefined || meta.iptc !== undefined || leaked;
};

const segment = (marker: number, body: readonly number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];

/**
 * A square grey progressive JPEG that is a few kilobytes for each hundred scans, while decoding goes
 * over the whole image once for every scan.
 */
export const manyScanJpeg = (size: number, scans: number): Uint8Array => {
  const blocks = Math.ceil(size / 8) ** 2;
  const side = [size >> 8, size & 0xff];
  // One code of one bit in each table: "no difference" and "nothing in the next 16,384 blocks".
  const oneCode = [1, ...Array<number>(15).fill(0)];
  const start = [
    ...[0xff, 0xd8],
    ...segment(0xdb, [0, ...Array<number>(64).fill(1)]),
    ...segment(0xc2, [8, ...side, ...side, 1, 1, 0x11, 0]),
    ...segment(0xc4, [0x00, ...oneCode, 0x00]),
    ...segment(0xc4, [0x10, ...oneCode, 0xe0]),
    ...segment(0xda, [1, 1, 0, 0, 0, 0]),
    ...Array<number>(Math.ceil(blocks / 8)).fill(0),
  ];
  const runBits = Math.ceil(blocks / 16_384) * 15;
  const scan = Buffer.from([
    ...segment(0xda, [1, 1, 0, 1, 63, 0]),
    ...Array<number>(Math.ceil(runBits / 8)).fill(0),
  ]);
  const rest = Array.from({ length: scans - 1 }, () => scan);
  return Buffer.concat([Buffer.from(start), ...rest, Buffer.from([0xff, 0xd9])]);
};
