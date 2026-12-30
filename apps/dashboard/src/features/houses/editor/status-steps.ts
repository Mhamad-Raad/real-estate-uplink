import type { ListingStatus, StaffRole } from '@uplink/contracts';
import { roleCan } from '@/lib/staff-role';

/** Whether a role may move a house to this status (PLAN §7): the API checks the same itself. */
export const roleMayMoveTo = (role: StaffRole, status: ListingStatus): boolean => {
  switch (status) {
    case 'published':
    case 'rejected':
    case 'archived':
      return roleCan(role, 'publish');
    case 'draft':
    case 'in_review':
    case 'reserved':
    case 'sold':
    case 'rented':
      return roleCan(role, 'editHouses');
  }
};
