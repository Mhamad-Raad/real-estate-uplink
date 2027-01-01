import { samplePhoto } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { rebaseOrder } from './photo-order';

const [a, b, c, d] = [0, 1, 2, 3].map((index) => samplePhoto('order', index, index)) as [
  ReturnType<typeof samplePhoto>,
  ReturnType<typeof samplePhoto>,
  ReturnType<typeof samplePhoto>,
  ReturnType<typeof samplePhoto>,
];

describe('rebaseOrder', () => {
  it('keeps the order made here and puts a photo that arrived last', () => {
    expect(rebaseOrder([c, a, b], [a, b, c], [a, b, c, d])).toEqual([c, a, b, d]);
  });

  it('drops a photo that was removed', () => {
    expect(rebaseOrder([c, a, b], [a, b, c], [a, c])).toEqual([c, a]);
  });

  it('gives up when someone else ordered them too', () => {
    expect(rebaseOrder([c, a, b], [a, b, c], [b, a, c])).toBeUndefined();
  });
});
