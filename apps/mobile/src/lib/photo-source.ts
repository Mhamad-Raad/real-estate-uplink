import type { Photo } from '@uplink/contracts';
import { samplePhotoSource } from '@/mocks/sample-photos';

/**
 * What `expo-image` loads for a photo: every size the API offers, so it picks the one that fits
 * the screen, or the bundled file for a sample photo.
 */
export const photoSource = ({ variants, width, height }: Photo) => {
  const [smallest] = variants;
  const sample = smallest && samplePhotoSource(smallest.url);
  if (sample !== undefined) return sample;
  return variants.map((variant) => ({
    uri: variant.url,
    width: variant.width,
    height: Math.round((variant.width * height) / width),
  }));
};
