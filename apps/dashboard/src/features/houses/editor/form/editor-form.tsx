'use client';

import type { ReactNode, SubmitEventHandler } from 'react';
import type { FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import type { SaveTrouble, useListingForm } from './use-listing-form';

type EditorFormProps = {
  readonly label: string;
  readonly onSubmit: SubmitEventHandler<HTMLFormElement>;
  readonly isSaving: boolean;
  readonly isDirty: boolean;
  /** Set after a save was tried with fields that still break a rule. */
  readonly hasErrors: boolean;
  readonly outsideError: string | undefined;
  readonly trouble: SaveTrouble;
  readonly onReset: () => void;
  readonly onReload: () => void;
  readonly children: ReactNode;
};

/** A tab's form with its save bar: save, undo, and what to do when a save did not go through. */
export const EditorForm = ({
  label,
  onSubmit,
  isSaving,
  isDirty,
  hasErrors,
  outsideError,
  trouble,
  onReset,
  onReload,
  children,
}: EditorFormProps) => {
  const { t } = useTranslation();
  return (
    <form aria-label={label} noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      {children}
      <SaveTroubleNote trouble={trouble} onReload={onReload} />
      {(hasErrors || outsideError !== undefined) && trouble === null && (
        <p role="alert" className="text-body text-danger">
          {outsideError ?? t('dashboardHouses.save.invalid')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button type="submit" isLoading={isSaving}>
          {t('dashboardHouses.save.button')}
        </Button>
        {isDirty && (
          <>
            <Button variant="ghost" onClick={onReset} disabled={isSaving}>
              {t('dashboardHouses.save.reset')}
            </Button>
            <span className="text-caption text-text-3">{t('dashboardHouses.save.unsaved')}</span>
          </>
        )}
      </div>
    </form>
  );
};

/** A save that did not go through: someone saved first, the house was refused, or it failed. */
export const SaveTroubleNote = ({
  trouble,
  onReload,
}: {
  readonly trouble: SaveTrouble;
  readonly onReload: () => void;
}) => {
  const { t } = useTranslation();
  switch (trouble) {
    case null:
      return null;
    case 'conflict':
    case 'refused':
      return (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-card border border-warning/50 bg-warning/12 p-4"
        >
          <p className="text-body-strong text-text">{t(`dashboardHouses.save.${trouble}Title`)}</p>
          <p className="text-body text-text-2">{t(`dashboardHouses.save.${trouble}Body`)}</p>
          <div>
            <Button variant="secondary" onClick={onReload}>
              {t('dashboardHouses.save.reload')}
            </Button>
          </div>
        </div>
      );
    case 'failed':
      return (
        <p role="alert" className="text-body text-danger">
          {t('dashboardHouses.save.failed')}
        </p>
      );
  }
};

type FrameProps<Values extends FieldValues> = {
  readonly state: ReturnType<typeof useListingForm<Values>>;
  readonly label: string;
  readonly children: ReactNode;
};

/** Connects a tab's form state to its save bar. */
export const ListingFormFrame = <Values extends FieldValues>({
  state: { form, submit, reload, isSaving, trouble },
  label,
  children,
}: FrameProps<Values>) => {
  const { isDirty, errors, submitCount } = form.formState;
  const outside = errors.root?.outside;
  return (
    <EditorForm
      label={label}
      onSubmit={(event) => {
        void submit(event);
      }}
      isSaving={isSaving}
      isDirty={isDirty}
      hasErrors={submitCount > 0 && Object.keys(errors).length > 0}
      outsideError={typeof outside?.message === 'string' ? outside.message : undefined}
      trouble={trouble}
      onReset={() => {
        form.reset();
      }}
      onReload={() => {
        void reload();
      }}
    >
      {children}
    </EditorForm>
  );
};
