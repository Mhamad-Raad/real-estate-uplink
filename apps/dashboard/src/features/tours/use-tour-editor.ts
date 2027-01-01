'use client';

import { isUplinkApiError, useChangeTourStatus, useSaveTour } from '@uplink/api-client';
import { type StaffTour, tourRuleCodes, type TourStatus, type TourWrite } from '@uplink/contracts';
import { useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { refusedRuleOf } from '@/lib/write-error';
import { toast } from '@/ui';
import { draftProblems, draftReducer, isSameTour, stopsSave, writableParts } from './tour-draft';

/** One write runs at a time (`isWriting`): each names the version the one before gave the tour. */
const useWrites = (listingId: string) => {
  const save = useSaveTour(listingId);
  const changeStatus = useChangeTourStatus(listingId);
  return { save, changeStatus, isWriting: save.isPending || changeStatus.isPending };
};

/**
 * Publishes the saved draft, also over an earlier published one, or hides the tour. `onChanged` gets
 * the tour with its new version, which the next write must name.
 */
const useStatusChange = (
  changeStatus: ReturnType<typeof useChangeTourStatus>,
  saved: StaffTour,
  onChanged: (tour: StaffTour) => void,
  onFailure: (error: unknown) => void,
) => {
  const { t } = useTranslation();
  return (status: TourStatus) => {
    changeStatus.mutate(
      { version: saved.version, status },
      {
        onSuccess: (changed) => {
          onChanged(changed);
          toast.success(
            t(`dashboardTours.${status === 'published' ? 'published' : 'unpublished'}`),
          );
        },
        onError: onFailure,
      },
    );
  };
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
  isWriting: boolean,
  reset: (tour: StaffTour) => void,
) => {
  const [base, setBase] = useState(saved);
  // Right after a save the page may still hold the older tour: only a newer version is news.
  const isNewer = !isWriting && saved.version > base.version;
  if (isNewer && isSameTour(draft, base)) {
    setBase(saved);
    reset(saved);
  }
  return { base, setBase, isStale: isNewer && !isSameTour(draft, base) };
};

/**
 * What a failed write says. The API may refuse the version it named as old; that conflict is over
 * once the draft stands on another version.
 */
const useRefusedVersion = (version: number) => {
  const { t } = useTranslation();
  const [refused, setRefused] = useState<number>();
  return {
    isRefused: refused === version,
    onFailure: (error: unknown) => {
      if (isUplinkApiError(error) && error.code === 'VERSION_CONFLICT') setRefused(version);
      else toast.error(t(`dashboardTours.${failureOf(error)}`));
    },
    forget: () => {
      setRefused(undefined);
    },
  };
};

/** The tour being edited, its problems, and saving and publishing with the version read. */
export const useTourEditor = (listingId: string, saved: StaffTour, reload: Reload) => {
  const { t } = useTranslation();
  const [draft, dispatch] = useReducer(draftReducer, saved, writableParts);
  const { save, changeStatus, isWriting } = useWrites(listingId);
  const { base, setBase, isStale } = useBase(saved, draft, isWriting, (tour) => {
    dispatch({ type: 'reset', tour: writableParts(tour) });
  });
  const isDirty = !isSameTour(draft, base);
  const problems = useMemo(() => draftProblems(draft), [draft]);
  const canSave = isDirty && !isWriting && !problems.some(stopsSave);

  useLeaveGuard(isDirty);

  const { isRefused, onFailure, forget } = useRefusedVersion(base.version);

  const onSave = () => {
    if (!canSave) return;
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

  const changeTo = useStatusChange(changeStatus, base, setBase, onFailure);

  const onReload = async () => {
    const fresh = await reload();
    if (!fresh) return;
    setBase(fresh);
    dispatch({ type: 'reset', tour: writableParts(fresh) });
    forget();
  };

  return {
    draft,
    dispatch,
    problems,
    isDirty,
    canSave,
    hasConflict: isRefused || isStale,
    isSaving: save.isPending,
    isChangingStatus: changeStatus.isPending,
    onSave,
    onChangeStatus: (status: TourStatus) => {
      if (!isWriting) changeTo(status);
    },
    onReload,
  };
};

export type TourEditorState = ReturnType<typeof useTourEditor>;
