'use client';

import type { StaffTour, Tour } from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, PageHeader } from '@/ui';
import { publishBlocker, PublishActions } from './publish-actions';
import { PreviewDialog } from './preview-dialog';
import type { TourEditorState } from './use-tour-editor';

type EditorHeaderProps = {
  readonly code: string;
  readonly saved: StaffTour;
  readonly preview: Tour;
  readonly editor: TourEditorState;
  readonly canEdit: boolean;
  readonly canPublish: boolean;
};

/** The title, where the tour stands, and its main actions: preview, save, publish. */
export const EditorHeader = ({
  code,
  saved,
  preview,
  editor,
  canEdit,
  canPublish,
}: EditorHeaderProps) => {
  const { t } = useTranslation();
  const isPublished = saved.status === 'published';
  const noteId = useId();
  const blocker = publishBlocker(editor);
  const canSave = editor.isDirty && editor.problems.length === 0;
  return (
    <>
      <PageHeader title={t('dashboardTours.editorTitle', { code: isolateLtr(code) })}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isPublished ? 'success' : 'neutral'}>
            {t(`dashboardTours.status.${saved.status}`)}
          </Badge>
          {saved.hasUnpublishedChanges && (
            <Badge tone="warning">{t('dashboardTours.changesHidden')}</Badge>
          )}
          <span role="status" className="text-caption text-text-3">
            {editor.isDirty ? t('dashboardTours.unsaved') : t('dashboardTours.allSaved')}
          </span>
          <PreviewDialog tour={preview} />
          {canEdit && (
            <Button isLoading={editor.isSaving} disabled={!canSave} onClick={editor.onSave}>
              {t('dashboardTours.save')}
            </Button>
          )}
          {canPublish && <PublishActions saved={saved} editor={editor} noteId={noteId} />}
        </div>
      </PageHeader>
      {canPublish && blocker !== undefined && (
        <p id={noteId} className="-mt-6 mb-6 text-caption text-text-3">
          {t(`dashboardTours.${blocker}`)}
        </p>
      )}
      {!canEdit && (
        <p role="note" className="mb-6 rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardTours.readOnly')}
        </p>
      )}
      {editor.hasConflict && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center gap-3 rounded-input bg-warning/12 p-4 text-body text-text"
        >
          <span className="flex-1">{t('dashboardTours.conflict')}</span>
          <Button
            variant="secondary"
            onClick={() => {
              void editor.onReload();
            }}
          >
            {t('dashboardTours.reload')}
          </Button>
        </div>
      )}
    </>
  );
};
