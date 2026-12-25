import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ArchiveAreaRequest,
  CreateAreaRequest,
  InviteStaffRequest,
  ReorderHomeSectionsRequest,
  SaveHomeSectionRequest,
  StaffArea,
  StaffAreaQuery,
  UpdateAreaRequest,
  UpdateLeadRequest,
  UpdateSettingsRequest,
  UpdateStaffRequest,
  UpdateSubmissionRequest,
} from '@uplink/contracts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';

/**
 * A staff write: on success it refreshes what it changed, the Overview numbers and the activity
 * log (every staff write is recorded there).
 */
const useStaffWrite = <Variables, Result>(
  write: (variables: Variables) => Promise<Result>,
  changed: readonly QueryKey[],
) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () =>
      Promise.all(
        [...changed, queryKeys.staff.overview(), queryKeys.staff.activity()].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      ),
  });
};

export const useUpdateSubmission = (id: string) => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: UpdateSubmissionRequest) => api.staff.updateSubmission(id, request),
    [queryKeys.staff.submissions(), queryKeys.staff.submission(id)],
  );
};

export const useUpdateLead = (id: string) => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: UpdateLeadRequest) => api.staff.updateLead(id, request),
    [queryKeys.staff.leads(), queryKeys.staff.lead(id)],
  );
};

export const useHomeSections = () => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.homeSections(),
    queryFn: ({ signal }) => api.staff.listHomeSections({ signal }),
  });
};

/** Pass `id: null` to add a section. */
export const useSaveHomeSection = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    ({ id, request }: { readonly id: string | null; readonly request: SaveHomeSectionRequest }) =>
      api.staff.saveHomeSection(id, request),
    [queryKeys.staff.homeSections(), queryKeys.public.all()],
  );
};

export const useReorderHomeSections = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: ReorderHomeSectionsRequest) => api.staff.reorderHomeSections(request),
    [queryKeys.staff.homeSections(), queryKeys.public.all()],
  );
};

/** `initial` is a list the server already loaded for this page, so the first paint shows it. */
export const useStaffAreas = (query: StaffAreaQuery = {}, initial?: readonly StaffArea[]) => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.areas(query),
    queryFn: ({ signal }) => api.staff.listAreas(query, { signal }),
    ...(initial === undefined ? {} : { initialData: initial }),
  });
};

export const useCreateArea = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: CreateAreaRequest) => api.staff.createArea(request),
    [queryKeys.staff.areas(), queryKeys.public.all()],
  );
};

export const useUpdateArea = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    ({ id, request }: { readonly id: string; readonly request: UpdateAreaRequest }) =>
      api.staff.updateArea(id, request),
    [queryKeys.staff.areas(), queryKeys.public.all()],
  );
};

export const useSetAreaArchived = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    ({ id, request }: { readonly id: string; readonly request: ArchiveAreaRequest }) =>
      api.staff.setAreaArchived(id, request),
    [queryKeys.staff.areas(), queryKeys.public.all()],
  );
};

export const useTeam = () => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.team(),
    queryFn: ({ signal }) => api.staff.listTeam({ signal }),
  });
};

export const useInviteStaff = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: InviteStaffRequest) => api.staff.inviteStaff(request),
    [queryKeys.staff.team()],
  );
};

export const useUpdateStaff = (id: string) => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: UpdateStaffRequest) => api.staff.updateStaff(id, request),
    [queryKeys.staff.team()],
  );
};

export const useSettings = () => {
  const api = useUplinkApi();
  return useQuery({
    queryKey: queryKeys.staff.settings(),
    queryFn: ({ signal }) => api.staff.getSettings({ signal }),
  });
};

export const useUpdateSettings = () => {
  const api = useUplinkApi();
  return useStaffWrite(
    (request: UpdateSettingsRequest) => api.staff.updateSettings(request),
    // A new exchange rate changes every US price, so all staff and public data is refreshed.
    [queryKeys.staff.all(), queryKeys.public.all()],
  );
};
