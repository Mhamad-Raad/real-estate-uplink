import { createMapStyle } from '@uplink/map-style';
import { useMemo } from 'react';
import { useLocale } from './locale';
import { MAP_GLYPHS_FOLDER } from './map-glyphs-folder';
import { useTheme } from './theme';

/** The map library reads `asset://` from the files inside the app, on both platforms. */
const GLYPHS = `asset://${MAP_GLYPHS_FOLDER}/{fontstack}/{range}.pbf`;

/** Our map style in the app's mode and language. */
export const useMapStyle = () => {
  const { color } = useTheme();
  const locale = useLocale();
  // The palette changes only with the mode, so the style is rebuilt only then or on a new language.
  return useMemo(() => createMapStyle(color, locale, GLYPHS), [color, locale]);
};
