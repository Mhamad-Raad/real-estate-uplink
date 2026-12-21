import { encodeTourMessage, mediaOrigin, type Tour, type TourCommand } from '@uplink/contracts';

/**
 * The script that hands one command to the viewer page. The message travels as a JSON string
 * literal, so no part of it can run as code.
 */
export const commandScript = (command: TourCommand) =>
  `window.uplinkTour && window.uplinkTour.receive(${JSON.stringify(encodeTourMessage(command))}); true;`;

/**
 * The address the page is given: the media host of the tour. A page without one cannot use web
 * storage, and the viewer refuses to start without it.
 */
export const viewerPageUrl = (tour: Tour) => {
  const firstImage = tour.scenes.find(({ id }) => id === tour.startSceneId)?.tiles.baseUrl;
  const origin = firstImage === undefined ? undefined : mediaOrigin(firstImage);
  return origin === undefined ? 'about:blank' : `${origin}/`;
};

/**
 * The page is loaded from a string, and this decides every navigation in it: anything else is
 * refused and never opens in the browser or another app (the WebView allows every origin and asks).
 */
export const isViewerPage = (url: string, pageUrl: string) =>
  url === pageUrl || url === 'about:blank';
