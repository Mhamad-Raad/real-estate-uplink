import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssignPhotographerRequest, StaffListing } from '@uplink/contracts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';
import { keepAnswer, useRefreshAround } from './record-cache.ts';

/** Who `house` can go to, and who has it. The names on screen stay while new ones load. */
export const useHousePhotographers = ({
  id,
  photographerId,
}: Pick<StaffListing, 'id' | 'photographerId'>) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.housePhotographers(id, photographerId),
    queryFn: ({ signal }) => api.staff.listHousePhotographers(id, { signal }),
    placeholderData: keepPreviousData,
  });
};

/**
 * After a failure the house and the names are read again: only the answer may have been lost, or
 * someone was switched off. The save never waits for these reads, and offline it fails at once
 * instead of waiting for the connection.
 */
export const useAssignPhotographer = (id: string) => {
  const api = useUplinkApi();
  const client = useQueryClient();
  const refresh = useRefreshAround();
  return useMutation({
    networkMode: 'always',
    mutationFn: (request: AssignPhotographerRequest) => api.staff.assignPhotographer(id, request),
    onSuccess: async (listing) => {
      await keepAnswer(client, queryKeys.staff.listing(id), listing);
      void refresh(id);
    },
    onError: () => {
      // The key of the names starts with the house's, so this reads both.
      void client.invalidateQueries({ queryKey: queryKeys.staff.listing(id) });
    },
  });
};
