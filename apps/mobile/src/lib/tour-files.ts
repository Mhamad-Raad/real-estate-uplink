import { tilePath, type SceneTiles, type Tour } from '@uplink/contracts';
import { bundledMedia } from './bundled-media';

/** A picture the app hands the viewer page itself, for one media URL of the tour. */
export type LocalTourFile = { readonly url: string; readonly data: string };

const tileUrls = ({ tilesUrl, levels }: SceneTiles) => {
  const folder = tilesUrl.endsWith('/') ? tilesUrl : `${tilesUrl}/`;
  const urls: string[] = [];
  levels.forEach(({ cols, rows }, level) => {
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) urls.push(`${folder}${tilePath(level, col, row)}`);
    }
  });
  return urls;
};

/**
 * The pictures of a tour that are already in the app. A real tour has none, and the page loads it
 * from the media host. A room is in the app whole or not at all, so its tiles are looked up only when
 * its base image is there: 60 real rooms have almost 10,000 tiles.
 */
export const localTourFiles = (tour: Tour): LocalTourFile[] => {
  const { tourPicture } = bundledMedia();
  const pictures = (urls: readonly string[]) =>
    urls.flatMap((url) => {
      const data = tourPicture(url);
      return data === undefined ? [] : [{ url, data }];
    });
  return tour.scenes.flatMap(({ tiles }) => {
    const base = pictures([tiles.baseUrl]);
    return base.length === 0 ? [] : [...base, ...pictures(tileUrls(tiles))];
  });
};
