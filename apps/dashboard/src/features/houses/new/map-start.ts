import type { Point, StaffArea } from '@uplink/contracts';

/** The middle of Slemani, for when no area has a centre yet. */
const SLEMANI: Point = { lat: 35.5613, lng: 45.4329 };

/** Where the map opens for a new house: its area, else the area's city, else any city. */
export const mapStart = (areas: readonly StaffArea[], areaId: string): Point => {
  const area = areas.find(({ id }) => id === areaId);
  const city = areas.find(({ id }) => id === area?.parentId);
  const anyCity = areas.find(({ kind, centroid }) => kind === 'city' && centroid !== null);
  return area?.centroid ?? city?.centroid ?? anyCity?.centroid ?? SLEMANI;
};
