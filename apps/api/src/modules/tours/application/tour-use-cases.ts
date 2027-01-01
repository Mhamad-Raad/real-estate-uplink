import type { HashText } from './read-folder.ts';
import { createSendRoom, type SendRoomDependencies } from './send-room.ts';
import {
  createCancelTourImport,
  createGetTourImport,
  createStartTourImport,
} from './staff-tour-imports.ts';
import { createChangeTourStatus, createGetTour, createSaveTour } from './staff-tours.ts';

/** What staff do with the tour of a house. */
export const createTourUseCases = (
  dependencies: SendRoomDependencies & { readonly hashText: HashText },
) => ({
  getTour: createGetTour(dependencies),
  saveTour: createSaveTour(dependencies),
  changeTourStatus: createChangeTourStatus(dependencies),
  getTourImport: createGetTourImport(dependencies),
  startTourImport: createStartTourImport(dependencies),
  cancelTourImport: createCancelTourImport(dependencies),
  sendRoom: createSendRoom(dependencies),
});

export type TourUseCases = ReturnType<typeof createTourUseCases>;
