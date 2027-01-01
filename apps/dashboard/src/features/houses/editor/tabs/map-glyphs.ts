import { FONTS, KURDISH_RANGE, OPENFREEMAP_GLYPHS } from '@uplink/map-style';

const addressOf = (font: string) =>
  OPENFREEMAP_GLYPHS.replace('{fontstack}', font).replace('{range}', KURDISH_RANGE);

/** The bundler serves these two files from our own origin. */
const OURS = new Map<string, string>([
  [
    addressOf(FONTS.regular[0]),
    new URL('@uplink/map-style/glyphs/Noto Sans Regular/64256-64511.pbf', import.meta.url).href,
  ],
  [
    addressOf(FONTS.bold[0]),
    new URL('@uplink/map-style/glyphs/Noto Sans Bold/64256-64511.pbf', import.meta.url).href,
  ],
]);

/**
 * The map asks OpenFreeMap for its letters. The joined Kurdish ones are only in our own files, so
 * those requests go there.
 */
export const withKurdishGlyphs = (url: string) => {
  const ours = OURS.get(decodeURI(url));
  return ours === undefined ? undefined : { url: ours };
};
