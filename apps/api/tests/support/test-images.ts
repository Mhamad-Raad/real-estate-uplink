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
