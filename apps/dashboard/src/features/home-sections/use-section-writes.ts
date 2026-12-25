'use client';

import { useHomeSections, useReorderHomeSections, useSaveHomeSection } from '@uplink/api-client';
import type { StaffHomeSection } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { writeErrorOf } from '@/lib/write-error';
import { toast } from '@/ui';
import { moveItem } from '@/lib/move-item';
import { writableSection } from './section-draft';

/**
 * Toasts a failed write in the words for its kind. After a conflict the sections are read again,
 * so the next try starts from the newest version; `onConflict` lets an editor close.
 */
export const useWriteFailure = (onConflict?: () => void) => {
  const { t } = useTranslation();
  const sections = useHomeSections();
  return (error: unknown) => {
    const isConflict = writeErrorOf(error) === 'conflict';
    toast.error(t(isConflict ? 'dashboardHomeSections.conflict' : 'dashboardHomeSections.failed'));
    if (!isConflict) return;
    void sections.refetch();
    onConflict?.();
  };
};

/**
 * Moving and switching sections. The new order shows at once and goes back if the save fails;
 * one write at a time, since each needs what the last one returned.
 */
export const useSectionWrites = (sections: readonly StaffHomeSection[]) => {
  const { t } = useTranslation();
  const onFailure = useWriteFailure();
  const reorder = useReorderHomeSections();
  const save = useSaveHomeSection();
  const [order, setOrder] = useState<readonly string[]>();
  const byId = new Map(sections.map((section) => [section.id, section]));
  const shown = (order ?? sections.map(({ id }) => id)).flatMap((id) => byId.get(id) ?? []);
  const move = (from: number, to: number) => {
    const ids = moveItem(
      shown.map(({ id }) => id),
      from,
      to,
    );
    setOrder(ids);
    reorder.mutate(
      { ids },
      {
        onSuccess: () => toast.success(t('dashboardHomeSections.reordered')),
        onError: onFailure,
        onSettled: () => {
          setOrder(undefined);
        },
      },
    );
  };
  const toggle = (section: StaffHomeSection, title: string, isActive: boolean) => {
    save.mutate(
      {
        id: section.id,
        request: { version: section.version, section: { ...writableSection(section), isActive } },
      },
      {
        onSuccess: () =>
          toast.success(
            t(isActive ? 'dashboardHomeSections.shownNow' : 'dashboardHomeSections.hiddenNow', {
              title,
            }),
          ),
        onError: onFailure,
      },
    );
  };
  return { shown, move, toggle, isBusy: reorder.isPending || save.isPending };
};
