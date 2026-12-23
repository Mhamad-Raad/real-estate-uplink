import { sampleTourFile } from '@uplink/contracts/samples';
import { SAMPLE_TOUR_JPEGS } from './sample-tour-files';

/**
 * The bundled picture for a sample tour URL, which points at a host that does not exist, as a
 * data URL the viewer page can draw. Undefined for a real tour.
 */
export const sampleTourData = (url: string): string | undefined => {
  const file = sampleTourFile(url);
  const jpeg = file === undefined ? undefined : SAMPLE_TOUR_JPEGS[file];
  return jpeg === undefined ? undefined : `data:image/jpeg;base64,${jpeg}`;
};
