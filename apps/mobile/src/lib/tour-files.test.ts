import { localizeTour, parseTourCommand, type Tour } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { sampleMedia } from '@/mocks';
import { provideBundledMedia } from './bundled-media';
import { localTourFiles } from './tour-files';

const samples = createSamples();

const sampleTour = (): Tour => {
  const [tour] = samples.tours;
  if (!tour) throw new Error('The samples have tours.');
  return localizeTour(tour, 'ckb');
};

describe('localTourFiles', () => {
  it('gives nothing when the app was given no pictures', () => {
    expect(localTourFiles(sampleTour())).toEqual([]);
  });

  it('gives every picture of a sample tour from the app', () => {
    provideBundledMedia(sampleMedia);
    const tour = sampleTour();
    const files = localTourFiles(tour);
    // One base and 4 × 2 tiles per room.
    expect(files).toHaveLength(tour.scenes.length * 9);
    expect(files.every(({ data }) => data.startsWith('data:image/jpeg;base64,/9j/'))).toBe(true);
  });

  it('makes files the viewer page accepts', () => {
    provideBundledMedia(sampleMedia);
    const files = localTourFiles(sampleTour());
    expect(files.length).toBeGreaterThan(0);
    for (const { url, data } of files) {
      expect(parseTourCommand(JSON.stringify({ type: 'localFile', url, data })).ok).toBe(true);
    }
  });

  it('gives nothing for a real tour', () => {
    const tour = sampleTour();
    const real: Tour = {
      ...tour,
      scenes: tour.scenes.map((scene) => ({
        ...scene,
        tiles: {
          ...scene.tiles,
          baseUrl: 'https://media.example.com/a/base.jpg',
          tilesUrl: 'https://media.example.com/a/tiles',
        },
      })),
    };
    const tourPicture = jest.fn(() => undefined);
    provideBundledMedia({ ...sampleMedia, tourPicture });
    expect(localTourFiles(real)).toEqual([]);
    // Asked once a room, not once a tile.
    expect(tourPicture).toHaveBeenCalledTimes(real.scenes.length);
  });
});
