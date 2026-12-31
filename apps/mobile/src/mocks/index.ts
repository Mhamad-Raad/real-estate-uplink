import type { BundledMedia } from '@/lib/bundled-media';
import { samplePhotoSource } from './sample-photos';
import { sampleTourData } from './sample-tour-media';

export { appApi } from './app-api';
export { sampleApi } from './sample-api';

/** The pictures of the sample houses, whose URLs point at a host that does not exist. */
export const sampleMedia: BundledMedia = {
  photo: samplePhotoSource,
  tourPicture: sampleTourData,
};
