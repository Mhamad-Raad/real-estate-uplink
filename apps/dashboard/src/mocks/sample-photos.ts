import { samplePhotoFile } from '@uplink/api-client/sample';
import type { SamplePhotoFile } from '@uplink/contracts/samples';
import type { StaticImageData } from 'next/image';
import house1 from './photos/house-1.jpg';
import house2 from './photos/house-2.jpg';
import house3 from './photos/house-3.jpg';

const FILES: Readonly<Record<SamplePhotoFile, StaticImageData>> = {
  'house-1.jpg': house1,
  'house-2.jpg': house2,
  'house-3.jpg': house3,
};

/** The photo in the dashboard for a sample URL, which points at a host that does not exist. */
export const samplePhotoImage = (url: string): StaticImageData | undefined => {
  const file = samplePhotoFile(url);
  return file === undefined ? undefined : FILES[file];
};
