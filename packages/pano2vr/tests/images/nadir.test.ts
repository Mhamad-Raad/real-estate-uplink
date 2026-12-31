import { describe, expect, it } from 'vitest';
import { coverNadir } from '../../src/images/nadir.ts';
import { createImage } from '../../src/images/raw-image.ts';

describe('coverNadir', () => {
  it('refuses a patch that does not fit on the bottom face, or a face too small to sample', () => {
    const face = createImage(64, 64);
    expect(() => {
      coverNadir(face, { radius: 40, feather: 3 });
    }).toThrow(/must fit/);
    expect(() => {
      coverNadir(face, { radius: -1, feather: 0 });
    }).toThrow(/must fit/);
    expect(() => {
      coverNadir(createImage(1, 1), { radius: 10, feather: 0 });
    }).toThrow(/too small/);
  });
});
