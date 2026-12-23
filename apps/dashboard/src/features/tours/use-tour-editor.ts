'use client';

import { isUplinkApiError, useChangeTourStatus, useSaveTour } from '@uplink/api-client';
import type { StaffTour, TourWrite } from '@uplink/contracts';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/ui';
import { draftProblems, draftReducer, isSameTour, writableParts } from './tour-draft';

/** Leaving with unsaved changes asks first; the browser words the question itself. */
const useLeaveWarning = (isDirty: boolean) => {
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [isDirty]);
};

/** Publishes a saved tour, or hides a published one from customers. */
const useStatusChange = (
  listingId: string,
  saved: StaffTour,
  onFailure: (error: unknown) => void,
) => {
  const { t } = useTranslation();
  const changeStatus = useChangeTourStatus(listingId);
  const onChange = () => {
    const status = saved.status === 'published' ? 'draft' : 'published';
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
  const isNewer = !isSaving && saved.version !== base.version;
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

  useLeaveWarning(isDirty);

  const onFailure = (error: unknown) => {
    if (isUplinkApiError(error) && error.code === 'VERSION_CONFLICT') setHasSaveConflict(true);
    else toast.error(t('dashboardTours.failed'));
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
