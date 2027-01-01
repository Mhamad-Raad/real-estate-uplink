'use client';

import type { StaffTour } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog } from '@/ui';
import type { TourEditorState } from './use-tour-editor';

type PublishActionsProps = {
  readonly saved: StaffTour;
  readonly editor: TourEditorState;
  /** The words that say why it cannot be published now. */
  readonly noteId: string;
};

/** Why the draft cannot be published as it stands; the words are under this key. */
export const publishBlocker = ({
  isDirty,
  problems,
}: Pick<TourEditorState, 'isDirty' | 'problems'>) => {
  if (isDirty) return 'saveFirst' as const;
  return problems.length > 0 ? ('fixFirst' as const) : undefined;
};

/**
 * Asked before a tour with unpublished changes is hidden: the version customers see is not kept, so
 * showing the tour again shows them the changed one.
 */
const HideDialog = ({
  hasProblems,
  onHide,
  onClose,
}: {
  readonly hasProblems: boolean;
  readonly onHide: () => void;
  readonly onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      title={t('dashboardTours.hide.title')}
      description={t(hasProblems ? 'dashboardTours.hide.bodyToFix' : 'dashboardTours.hide.body')}
    >
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          {t('dashboardTours.hide.keep')}
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onClose();
            onHide();
          }}
        >
          {t('dashboardTours.hide.confirm')}
        </Button>
      </div>
    </Dialog>
  );
};

/** Hides a live tour: at once, or after a question when that loses what customers see now. */
const HideButton = ({ saved, editor, noteId }: PublishActionsProps) => {
  const { t } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const hide = () => {
    editor.onChangeStatus('draft');
  };
  return (
    <>
      <Button
        variant="secondary"
        isLoading={editor.isChangingStatus}
        disabled={editor.isDirty || editor.isSaving}
        aria-describedby={editor.isDirty ? noteId : undefined}
        onClick={() => {
          if (saved.hasUnpublishedChanges) setIsAsking(true);
          else hide();
        }}
      >
        {t('dashboardTours.unpublish')}
      </Button>
      {isAsking && (
        <HideDialog
          hasProblems={editor.problems.length > 0}
          onHide={hide}
          onClose={() => {
            setIsAsking(false);
          }}
        />
      )}
    </>
  );
};

/** Publishing the draft, or what changed since, and hiding the tour. For owners and admins. */
export const PublishActions = (props: PublishActionsProps) => {
  const { saved, editor, noteId } = props;
  const { t } = useTranslation();
  const isPublished = saved.status === 'published';
  const isBlocked = publishBlocker(editor) !== undefined;
  return (
    <>
      {(!isPublished || saved.hasUnpublishedChanges) && (
        <Button
          variant="secondary"
          isLoading={editor.isChangingStatus}
          disabled={isBlocked || editor.isSaving}
          aria-describedby={isBlocked ? noteId : undefined}
          onClick={() => {
            editor.onChangeStatus('published');
          }}
        >
          {t(isPublished ? 'dashboardTours.publishChanges' : 'dashboardTours.publish')}
        </Button>
      )}
      {isPublished && <HideButton {...props} />}
    </>
  );
};
