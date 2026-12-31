'use client';

import type { StaffTour } from '@uplink/contracts';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import type { TourEditorState } from './use-tour-editor';

/** Why the draft cannot be published as it stands; the words are under this key. */
export const publishBlocker = ({
  isDirty,
  problems,
}: Pick<TourEditorState, 'isDirty' | 'problems'>) => {
  if (isDirty) return 'saveFirst' as const;
  return problems.length > 0 ? ('fixFirst' as const) : undefined;
};

/** Publishing the draft, or what changed since, and hiding the tour. For owners and admins. */
export const PublishActions = ({
  saved,
  editor,
  noteId,
}: {
  readonly saved: StaffTour;
  readonly editor: TourEditorState;
  /** The words that say why it cannot be published now. */
  readonly noteId: string;
}) => {
  const { t } = useTranslation();
  const isPublished = saved.status === 'published';
  const isBlocked = publishBlocker(editor) !== undefined;
  return (
    <>
      {(!isPublished || saved.hasUnpublishedChanges) && (
        <Button
          variant="secondary"
          isLoading={editor.isChangingStatus}
          disabled={isBlocked}
          aria-describedby={isBlocked ? noteId : undefined}
          onClick={() => {
            editor.onChangeStatus('published');
          }}
        >
          {t(isPublished ? 'dashboardTours.publishChanges' : 'dashboardTours.publish')}
        </Button>
      )}
      {isPublished && (
        <Button
          variant="secondary"
          isLoading={editor.isChangingStatus}
          disabled={editor.isDirty}
          aria-describedby={editor.isDirty ? noteId : undefined}
          onClick={() => {
            editor.onChangeStatus('draft');
          }}
        >
          {t('dashboardTours.unpublish')}
        </Button>
      )}
    </>
  );
};
