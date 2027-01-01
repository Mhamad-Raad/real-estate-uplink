'use client';

import type { StaffTour } from '@uplink/contracts';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusPageTitle } from '@/lib/focus-near';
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

/** The Publish button that took the place of Hide, or the page's title when there is none to press. */
const focusNext = (actions: HTMLElement | null) => {
  if (actions === null) return;
  const publish = actions.querySelector<HTMLButtonElement>('[data-action="publish"]:enabled');
  if (publish === null) focusPageTitle(actions);
  else publish.focus();
};

/**
 * Publishing and hiding take away the button that was pressed, and the keyboard's place with it.
 * `onPress` notes the press, so a change made by someone else moves nobody's focus.
 */
const useKeptPlace = (actions: RefObject<HTMLElement | null>, saved: StaffTour) => {
  const isPressed = useRef(false);
  useEffect(() => {
    if (!isPressed.current) return;
    isPressed.current = false;
    // Still in a dialog that is closing, or moved on by hand.
    if (document.activeElement === document.body) focusNext(actions.current);
  }, [actions, saved.status, saved.hasUnpublishedChanges]);
  return () => {
    isPressed.current = true;
  };
};

/**
 * Asked before a tour with unpublished changes is hidden: the version customers see is not kept, so
 * showing the tour again shows them the changed one.
 */
const HideDialog = ({
  hasProblems,
  onHide,
  onClose,
  onReturnFocus,
}: {
  readonly hasProblems: boolean;
  readonly onHide: () => void;
  readonly onClose: () => void;
  readonly onReturnFocus: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Dialog
      open
      onReturnFocus={onReturnFocus}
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
const HideButton = ({
  saved,
  editor,
  noteId,
  actions,
  onPress,
}: PublishActionsProps & {
  readonly actions: RefObject<HTMLElement | null>;
  readonly onPress: () => void;
}) => {
  const { t } = useTranslation();
  const [isAsking, setIsAsking] = useState(false);
  const hide = () => {
    onPress();
    editor.onChangeStatus('draft');
  };
  return (
    <>
      <Button
        variant="secondary"
        data-action="hide"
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
          onReturnFocus={() => {
            // The answer may come before the dialog is gone; then so is the button.
            const button = actions.current?.querySelector<HTMLElement>('[data-action="hide"]');
            if (button) button.focus();
            else focusNext(actions.current);
          }}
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
  const actions = useRef<HTMLDivElement>(null);
  const onPress = useKeptPlace(actions, saved);
  return (
    <div ref={actions} className="contents">
      {(!isPublished || saved.hasUnpublishedChanges) && (
        <Button
          variant="secondary"
          data-action="publish"
          isLoading={editor.isChangingStatus}
          disabled={isBlocked || editor.isSaving}
          aria-describedby={isBlocked ? noteId : undefined}
          onClick={() => {
            onPress();
            editor.onChangeStatus('published');
          }}
        >
          {t(isPublished ? 'dashboardTours.publishChanges' : 'dashboardTours.publish')}
        </Button>
      )}
      {isPublished && <HideButton {...props} actions={actions} onPress={onPress} />}
    </div>
  );
};
