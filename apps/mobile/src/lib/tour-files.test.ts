import { localizeTour, parseTourCommand, type Tour } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { localTourFiles } from './tour-files';

const samples = createSamples();

const sampleTour = (): Tour => {
  const [tour] = samples.tours;
  if (!tour) throw new Error('The samples have tours.');
  return localizeTour(tour, 'ckb');
};

describe('localTourFiles', () => {
  it('gives every picture of a sample tour from the app', () => {
    const tour = sampleTour();
    const files = localTourFiles(tour);
    // One base and 4 × 2 tiles per room.
    expect(files).toHaveLength(tour.scenes.length * 9);
    expect(files.every(({ data }) => data.startsWith('data:image/jpeg;base64,/9j/'))).toBe(true);
  });

  it('makes files the viewer page accepts', () => {
    for (const { url, data } of localTourFiles(sampleTour())) {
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
    expect(localTourFiles(real)).toEqual([]);
  });
});
