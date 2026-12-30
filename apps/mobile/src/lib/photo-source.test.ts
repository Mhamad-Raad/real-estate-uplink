import type { Photo } from '@uplink/contracts';
import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';
import house2 from '../../assets/samples/house-2.jpg';
import { sampleMedia } from '@/mocks';
import { provideBundledMedia } from './bundled-media';
import { photoSource } from './photo-source';

describe('photoSource', () => {
  const photo = (urls: readonly string[]): Photo => ({
    id: '0f8fad5b-d9cb-469f-a165-70867728950e',
    width: 2000,
    height: 1000,
    placeholder: null,
    variants: urls.map((url, index) => ({ url, width: 640 * (index + 1) })),
  });

  it('shows a sample photo from the files in the app only when the app was given them', () => {
    const sample = photo([`${SAMPLE_MEDIA_ORIGIN}/photos/house-2.jpg`]);
    expect(photoSource(sample)).toEqual([expect.objectContaining({ width: 640 })]);
    provideBundledMedia(sampleMedia);
    expect(photoSource(sample)).toBe(house2);
  });

  it('offers every size of a real photo, with heights in proportion', () => {
    const real = photo([
      'https://media.example.com/a-640.webp',
      'https://media.example.com/a-1280.webp',
    ]);
    expect(photoSource(real)).toEqual([
      { uri: 'https://media.example.com/a-640.webp', width: 640, height: 320 },
      { uri: 'https://media.example.com/a-1280.webp', width: 1280, height: 640 },
    ]);
  });
});
