'use client';

import { isRefusedByApi, useDropTakenListing, useStaffListing } from '@uplink/api-client';
import { useStaffRole } from '@/lib/staff-role';

/**
 * The house the editor shows. `isTaken`: it was taken from this photographer while the page was
 * open, so the copy still here is not theirs to see and is dropped. Nobody else loses a page, and what they typed,
 * to a read that was refused.
 */
export const useShownHouse = (id: string) => {
  const house = useStaffListing(id);
  const { role } = useStaffRole();
  const isTaken = role === 'photographer' && isRefusedByApi(house.error);
  useDropTakenListing(id, isTaken);
  return { house, isTaken };
};
