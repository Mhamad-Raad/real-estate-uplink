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
import { isUplinkApiError } from '../errors.ts';
import { queryKeys } from '../query-keys.ts';
import { useUplinkApi } from './provider.tsx';

const useRefresh = () => {
  const client = useQueryClient();
  return (keys: readonly QueryKey[]) =>
    Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
};

/**
 * A staff write: on success it refreshes what it changed, the Overview numbers and the activity
 * log (every staff write is recorded there). Offline it fails at once: held back until the
 * connection returns, it would leave the member without an answer.
 */
const useStaffWrite = <Variables, Result>(
  write: (variables: Variables) => Promise<Result>,
  changed: readonly QueryKey[],
  onError?: (error: Error) => void,
) => {
  const refresh = useRefresh();
  return useMutation({
    networkMode: 'always',
    mutationFn: write,
    onSuccess: () => refresh([...changed, queryKeys.staff.overview(), queryKeys.staff.activity()]),
    ...(onError !== undefined && { onError }),
  });
};

/**
 * A write to one lead or submission. When someone else changed it first, the record and the lists
 * that show it are read again, so the next try sends the newest version.
 */
const useInboxWrite = <Variables, Result>(
  write: (variables: Variables) => Promise<Result>,
  changed: readonly QueryKey[],
) => {
  const refresh = useRefresh();
  return useStaffWrite(write, changed, (error) => {
    // Not awaited: the message about the conflict must not wait for the lists.
    if (isUplinkApiError(error) && error.code === 'VERSION_CONFLICT') void refresh(changed);
  });
};

export const useUpdateSubmission = (id: string) => {
  const api = useUplinkApi();
  return useInboxWrite(
    (request: UpdateSubmissionRequest) => api.staff.updateSubmission(id, request),
    [queryKeys.staff.submissions(), queryKeys.staff.submission(id)],
  );
};

export const useUpdateLead = (id: string) => {
  const api = useUplinkApi();
  return useInboxWrite(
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
