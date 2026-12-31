import { tilePath, type SceneTiles, type Tour } from '@uplink/contracts';
import { bundledMedia } from './bundled-media';

/** A picture the app hands the viewer page itself, for one media URL of the tour. */
export type LocalTourFile = { readonly url: string; readonly data: string };

const sceneUrls = ({ baseUrl, tilesUrl, levels }: SceneTiles) => {
  const folder = tilesUrl.endsWith('/') ? tilesUrl : `${tilesUrl}/`;
  const urls = [baseUrl];
  levels.forEach(({ cols, rows }, level) => {
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) urls.push(`${folder}${tilePath(level, col, row)}`);
    }
  });
  return urls;
};

/**
 * The pictures of a tour that are already in the app. A real tour has none, and the page loads it
 * over https.
 */
export const localTourFiles = (tour: Tour): LocalTourFile[] => {
  const { tourPicture } = bundledMedia();
  return tour.scenes
    .flatMap(({ tiles }) => sceneUrls(tiles))
    .flatMap((url) => {
      const data = tourPicture(url);
      return data === undefined ? [] : [{ url, data }];
    });
};
