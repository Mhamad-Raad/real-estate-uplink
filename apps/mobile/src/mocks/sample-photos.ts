import { type SamplePhotoFile, samplePhotoFile } from '@uplink/contracts/samples';
import house1 from '../../assets/samples/house-1.jpg';
import house2 from '../../assets/samples/house-2.jpg';
import house3 from '../../assets/samples/house-3.jpg';

const FILES: Readonly<Record<SamplePhotoFile, number>> = {
  'house-1.jpg': house1,
  'house-2.jpg': house2,
  'house-3.jpg': house3,
};

/** The photo in the app for a sample URL, which points at a host that does not exist. */
export const samplePhotoSource = (url: string): number | undefined => {
  const file = samplePhotoFile(url);
  return file === undefined ? undefined : FILES[file];
};
