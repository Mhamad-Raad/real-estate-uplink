import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { PublishedTour } from '../domain/tour.ts';
import type { PublicTours } from './ports.ts';

/** The published tour of a house customers may see. A draft or a hidden tour is not there. */
export const createGetPublicTour =
  (tours: PublicTours) =>
  async (code: string): Promise<PublishedTour> => {
    const tour = await tours.findByCode(code);
    if (tour === null) throw new NotFoundError('tour');
    return tour;
  };
