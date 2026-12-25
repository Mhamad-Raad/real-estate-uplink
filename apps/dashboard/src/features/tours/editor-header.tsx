'use client';

import type { StaffTour, Tour } from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, PageHeader } from '@/ui';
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
  const needsSaveId = useId();
  const isPublished = saved.status === 'published';
  const canSave = editor.isDirty && editor.problems.length === 0;
  return (
    <>
      <PageHeader title={t('dashboardTours.editorTitle', { code: isolateLtr(code) })}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isPublished ? 'success' : 'neutral'}>
            {t(`dashboardTours.status.${saved.status}`)}
          </Badge>
          <span role="status" className="text-caption text-text-3">
            {editor.isDirty ? t('dashboardTours.unsaved') : t('dashboardTours.allSaved')}
          </span>
          <PreviewDialog tour={preview} />
          {canEdit && (
            <Button isLoading={editor.isSaving} disabled={!canSave} onClick={editor.onSave}>
              {t('dashboardTours.save')}
            </Button>
          )}
          {canPublish && (
            <Button
              variant="secondary"
              isLoading={editor.isChangingStatus}
              disabled={editor.isDirty}
              aria-describedby={editor.isDirty ? needsSaveId : undefined}
              onClick={editor.onChangeStatus}
            >
              {t(isPublished ? 'dashboardTours.unpublish' : 'dashboardTours.publish')}
            </Button>
          )}
        </div>
      </PageHeader>
      {canPublish && editor.isDirty && (
        <p id={needsSaveId} className="-mt-6 mb-6 text-caption text-text-3">
          {t('dashboardTours.saveFirst')}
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
