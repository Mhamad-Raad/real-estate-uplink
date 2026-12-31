'use client';

import { useEffect } from 'react';

/**
 * Tells the owner of a sheet whether the form inside it has unsaved changes, for the sheet's
 * `hasChanges`. A form that goes away has none. `report` must be stable, such as a state setter.
 */
export const useReportChanges = (hasChanges: boolean, report: (hasChanges: boolean) => void) => {
  useEffect(() => {
    report(hasChanges);
    return () => {
      report(false);
    };
  }, [hasChanges, report]);
};
