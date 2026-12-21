import { tourSchema } from '@uplink/contracts';
import { LOCALES } from '@uplink/i18n';
import { nextRoom, sampleTour } from './sample-tour';

describe('sampleTour', () => {
  it.each(LOCALES)('is a valid tour of ten rooms in %s', (locale) => {
    const result = tourSchema.safeParse(sampleTour(locale));
    expect(result.success).toBe(true);
    expect(result.data?.scenes).toHaveLength(10);
  });

  it('walks forward and wraps around', () => {
    const tour = sampleTour('en');
    expect(nextRoom(tour, 'room-1')).toBe('room-2');
    expect(nextRoom(tour, 'room-10')).toBe('room-1');
  });
});
