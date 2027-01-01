'use client';

import { useLayoutEffect } from 'react';

/**
 * Tells the owner of a sheet whether the form inside it has unsaved changes, for the sheet's
 * `hasChanges`. A form that goes away has none. `report` must be stable, such as a state setter.
 */
export const useReportChanges = (hasChanges: boolean, report: (hasChanges: boolean) => void) => {
  // Before the screen is drawn: the sheet and its form must never disagree, however quick the click.
  useLayoutEffect(() => {
    report(hasChanges);
    return () => {
      report(false);
    };
  }, [hasChanges, report]);
};
