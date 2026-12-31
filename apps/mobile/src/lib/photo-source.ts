import type { Photo } from '@uplink/contracts';
import { bundledMedia } from './bundled-media';

/**
 * What `expo-image` loads for a photo: every size the API offers, so it picks the one that fits
 * the screen, or the file in the app for a bundled photo.
 */
export const photoSource = ({ variants, width, height }: Photo) => {
  const [smallest] = variants;
  const bundled = smallest && bundledMedia().photo(smallest.url);
  if (bundled !== undefined) return bundled;
  return variants.map((variant) => ({
    uri: variant.url,
    width: variant.width,
    height: Math.round((variant.width * height) / width),
  }));
};
