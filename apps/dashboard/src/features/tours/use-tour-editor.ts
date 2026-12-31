'use client';

import { isUplinkApiError, useChangeTourStatus, useSaveTour } from '@uplink/api-client';
import { type StaffTour, tourRuleCodes, type TourStatus, type TourWrite } from '@uplink/contracts';
import { useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { refusedRuleOf } from '@/lib/write-error';
import { toast } from '@/ui';
import { draftProblems, draftReducer, isSameTour, writableParts } from './tour-draft';

/** Publishes the saved draft, also over an earlier published one, or hides the tour. */
const useStatusChange = (
  listingId: string,
  saved: StaffTour,
  onFailure: (error: unknown) => void,
) => {
  const { t } = useTranslation();
  const changeStatus = useChangeTourStatus(listingId);
  const onChange = (status: TourStatus) => {
    changeStatus.mutate(
      { version: saved.version, status },
      {
        onSuccess: () =>
          toast.success(
            t(`dashboardTours.${status === 'published' ? 'published' : 'unpublished'}`),
          ),
        onError: onFailure,
      },
    );
  };
  return { onChange, isPending: changeStatus.isPending };
};

const failureOf = (error: unknown) =>
  refusedRuleOf(error, tourRuleCodes) === 'tour_not_walkable' ? 'notWalkable' : 'failed';

type Reload = () => Promise<StaffTour | null | undefined>;

/**
 * The tour the draft started from. A newer one from the server replaces it while nothing is
 * changed; with changes, it is a conflict, so a save never overwrites someone else's work.
 */
const useBase = (
  saved: StaffTour,
  draft: TourWrite,
  isSaving: boolean,
  reset: (tour: StaffTour) => void,
) => {
  const [base, setBase] = useState(saved);
  // Right after a save the page may still hold the older tour: only a newer version is news.
  const isNewer = !isSaving && saved.version > base.version;
  if (isNewer && isSameTour(draft, base)) {
    setBase(saved);
    reset(saved);
  }
  return { base, setBase, isStale: isNewer && !isSameTour(draft, base) };
};

/** The tour being edited, its problems, and saving and publishing with the version read. */
export const useTourEditor = (listingId: string, saved: StaffTour, reload: Reload) => {
  const { t } = useTranslation();
  const [draft, dispatch] = useReducer(draftReducer, saved, writableParts);
  const [hasSaveConflict, setHasSaveConflict] = useState(false);
  const save = useSaveTour(listingId);
  const { base, setBase, isStale } = useBase(saved, draft, save.isPending, (tour) => {
    dispatch({ type: 'reset', tour: writableParts(tour) });
  });
  const isDirty = !isSameTour(draft, base);
  const problems = useMemo(() => draftProblems(draft), [draft]);

  useLeaveGuard(isDirty);

  const onFailure = (error: unknown) => {
    if (isUplinkApiError(error) && error.code === 'VERSION_CONFLICT') setHasSaveConflict(true);
    else toast.error(t(`dashboardTours.${failureOf(error)}`));
  };

  const onSave = () => {
    if (problems.length > 0 || !isDirty) return;
    save.mutate(
      { version: base.version, tour: draft },
      {
        onSuccess: (stored) => {
          // The server keeps text trimmed; the draft takes what was stored unless typing went on.
          setBase(stored);
          dispatch({ type: 'saved', sent: draft, stored: writableParts(stored) });
          toast.success(t('dashboardTours.saved'));
        },
        onError: onFailure,
      },
    );
  };

  const status = useStatusChange(listingId, base, onFailure);

  const onReload = async () => {
    const fresh = await reload();
    if (!fresh) return;
    setBase(fresh);
    dispatch({ type: 'reset', tour: writableParts(fresh) });
    setHasSaveConflict(false);
  };

  return {
    draft,
    dispatch,
    problems,
    isDirty,
    hasConflict: hasSaveConflict || isStale,
    isSaving: save.isPending,
    isChangingStatus: status.isPending,
    onSave,
    onChangeStatus: status.onChange,
    onReload,
  };
};

export type TourEditorState = ReturnType<typeof useTourEditor>;
