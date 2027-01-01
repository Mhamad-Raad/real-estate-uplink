import { ROOM_PACK_MAX_FILES, TOUR_IMPORT_MAX_FILES, tourRuleCodes } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { TOUR_RULES } from './tour-errors.ts';
import { MAX_FILES_PER_IMPORT, MAX_FILES_PER_ROOM } from './tour-import.ts';

// The domain writes these out because it imports no package; this keeps them in step.
describe('the tours vocabulary', () => {
  it('has the rules and limits of the contracts', () => {
    expect(TOUR_RULES).toEqual(tourRuleCodes);
    expect(MAX_FILES_PER_ROOM).toBe(ROOM_PACK_MAX_FILES);
    expect(MAX_FILES_PER_IMPORT).toBe(TOUR_IMPORT_MAX_FILES);
  });
});
