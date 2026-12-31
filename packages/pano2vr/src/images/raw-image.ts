/** Raw RGB pixels: three bytes per pixel, row by row. */
export type RawImage = {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
};

export const CHANNELS = 3;

export const createImage = (width: number, height: number): RawImage => ({
  width,
  height,
  data: new Uint8Array(width * height * CHANNELS),
});

export type Region = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/** Copies `from` of `source` into `target`, with its top left corner at (`left`, `top`). */
export const copyPixels = (
  source: RawImage,
  from: Region,
  target: RawImage,
  { left, top }: { readonly left: number; readonly top: number },
) => {
  for (let row = 0; row < from.height; row++) {
    const start = ((from.top + row) * source.width + from.left) * CHANNELS;
    target.data.set(
      source.data.subarray(start, start + from.width * CHANNELS),
      ((top + row) * target.width + left) * CHANNELS,
    );
  }
};

/** Half as wide and high: each pixel is the average of the four it covers. Sides must be even. */
export const halve = (image: RawImage): RawImage => {
  const out = createImage(image.width / 2, image.height / 2);
  const { data } = image;
  const line = image.width * CHANNELS;
  let at = 0;
  for (let row = 0; row < image.height; row += 2) {
    for (let col = 0; col < image.width; col += 2) {
      for (let channel = 0; channel < CHANNELS; channel++) {
        const first = row * line + col * CHANNELS + channel;
        const sum =
          (data[first] ?? 0) +
          (data[first + CHANNELS] ?? 0) +
          (data[first + line] ?? 0) +
          (data[first + line + CHANNELS] ?? 0);
        out.data[at] = (sum + 2) >> 2;
        at += 1;
      }
    }
  }
  return out;
};
