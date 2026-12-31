/** The pixel work on a room: pure code on raw pixels. Reading and writing JPEGs is the caller's. */
export { readCubeFaces, tileImageSize } from './cube-faces.ts';
export { type NadirPatch, assertNadirFits } from './nadir.ts';
export { FLOOR_PATCH, type PanoramaWriter, renderRoom } from './panorama.ts';
export { type CubeFaces, type FlatView, equirectToFlat, stitchRows } from './projection.ts';
export { CHANNELS, type RawImage, type Region, createImage } from './raw-image.ts';
