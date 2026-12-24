import type { Photo } from '@uplink/contracts';
import type { StaticImageData } from 'next/image';
import { privatePhotoUrl } from '@/mocks/private-photos';
import { samplePhotoImage } from '@/mocks/sample-photos';

export type PhotoSource =
  | { readonly kind: 'bundled'; readonly image: StaticImageData }
  | {
      readonly kind: 'remote';
      readonly url: string;
      readonly width: number;
      readonly height: number;
    };

/**
 * What `next/image` shows for a photo: the bundled file for a sample photo, or the largest size
 * the API offers. Real media gets its own image host in Iteration 3.
 */
export const photoSource = ({ variants, width, height }: Photo): PhotoSource => {
  const [smallest] = variants;
  const sample = smallest && samplePhotoImage(smallest.url);
  if (sample !== undefined) return { kind: 'bundled', image: sample };
  const privateUrl = smallest && privatePhotoUrl(smallest.url);
  if (privateUrl !== undefined) return { kind: 'remote', url: privateUrl, width, height };
  const largest = variants.at(-1) ?? smallest;
  return {
    kind: 'remote',
    url: largest?.url ?? '',
    width: largest?.width ?? width,
    height: Math.round(((largest?.width ?? width) * height) / width),
  };
};
