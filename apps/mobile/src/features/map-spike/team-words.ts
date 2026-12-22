import { formatNumber } from '@uplink/i18n';

const plural = (count: number, one: string, many: string) =>
  `${formatNumber(count)} ${count === 1 ? one : many}`;

/** Words only our team sees on the spike screen. English in every language, never translated. */
export const TEAM_WORDS = {
  openCluster: 'Open the biggest cluster',
  openPin: 'Open a house',
  noCluster: 'No cluster on screen',
  clusterOpened: (houses: number, zoom: number) =>
    `Opened ${plural(houses, 'house', 'houses')} at zoom ${formatNumber(zoom)}`,
  frameRate: (fps: number, slowFrames: number) =>
    `JS thread: ${formatNumber(fps)} fps, ${plural(slowFrames, 'slow frame', 'slow frames')}`,
} as const;
