import type { CubeFacts } from './pano-xml.ts';

/** The width of the low image and of the smaller tile level. */
export const LOW_WIDTH = 4096;
export type PanoramaWidth = typeof LOW_WIDTH | 8192;

/**
 * How wide a room's panorama is made: 8192 px, or 4096 for faces up to 1024 px, whose four sides
 * have no more detail than that.
 */
export const roomPanoramaWidth = ({ faceSize }: Pick<CubeFacts, 'faceSize'>): PanoramaWidth =>
  faceSize * 4 > LOW_WIDTH ? 8192 : LOW_WIDTH;
