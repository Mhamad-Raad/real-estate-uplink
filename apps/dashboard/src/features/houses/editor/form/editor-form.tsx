'use client';

import type { ReactNode, SubmitEventHandler } from 'react';
import type { FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { Button, ReloadNote } from '@/ui';
import { type RefusalReason, refusalReasonsOf, type SaveTrouble } from './refusal';
import type { useListingForm } from './use-listing-form';

type EditorFormProps = {
  readonly label: string;
  readonly onSubmit: SubmitEventHandler<HTMLFormElement>;
  readonly isSaving: boolean;
  readonly isDirty: boolean;
  /** Set after a save was tried with fields that still break a rule. */
  readonly hasErrors: boolean;
  readonly outsideError: string | undefined;
  readonly trouble: SaveTrouble;
  readonly reasons: readonly RefusalReason[];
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
  reasons,
  onReset,
  onReload,
  children,
}: EditorFormProps) => {
  const { t } = useTranslation();
  return (
    <form aria-label={label} noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      {children}
      <SaveTroubleNote trouble={trouble} reasons={reasons} onReload={onReload} />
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

/** The rules the API named when it refused the house: what to fix, with nothing typed lost. */
export const RefusedNote = ({ reasons }: { readonly reasons: readonly RefusalReason[] }) => {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col gap-2 text-body text-danger">
      <p className="text-body-strong">{t('dashboardHouses.save.refusedTitle')}</p>
      <p>{t('dashboardHouses.save.refusedFix')}</p>
      <ul className="list-disc ps-5">
        {reasons.map((reason) => (
          <li key={reason}>{t(`dashboardHouses.errors.${reason}`)}</li>
        ))}
      </ul>
    </div>
  );
};

/** A save that did not go through: someone saved first, the house was refused, or it failed. */
export const SaveTroubleNote = ({
  trouble,
  reasons,
  onReload,
}: {
  readonly trouble: SaveTrouble;
  readonly reasons: readonly RefusalReason[];
  readonly onReload: () => void;
}) => {
  const { t } = useTranslation();
  switch (trouble) {
    case null:
      return null;
    case 'conflict':
    case 'refused':
      if (trouble === 'refused' && reasons.length > 0) return <RefusedNote reasons={reasons} />;
      return (
        <ReloadNote
          title={t(`dashboardHouses.save.${trouble}Title`)}
          body={t(`dashboardHouses.save.${trouble}Body`)}
          reloadLabel={t('dashboardHouses.save.reload')}
          onReload={onReload}
        />
      );
    case 'forbidden':
    case 'failed':
      return (
        <p role="alert" className="text-body text-danger">
          {t(`dashboardHouses.save.${trouble}`)}
        </p>
      );
  }
};

type FrameProps<Values extends FieldValues> = {
  readonly state: ReturnType<typeof useListingForm<Values>>;
  readonly label: string;
  readonly children: ReactNode;
};

/** The tab for a role that may look at the house but not change it. */
const ReadOnlyFields = ({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <p className="text-body text-text-2">{t('dashboardHouses.readOnly')}</p>
      <fieldset disabled aria-label={label} className="flex min-w-0 flex-col gap-6">
        {children}
      </fieldset>
    </div>
  );
};

/** Connects a tab's form state to its save bar, and asks before leaving with unsaved changes. */
export const ListingFormFrame = <Values extends FieldValues>({
  state: { form, submit, reload, isSaving, trouble, error },
  label,
  children,
}: FrameProps<Values>) => {
  const { isDirty, errors, submitCount } = form.formState;
  const outside = errors.root?.outside;
  const canEdit = useCan('editHouses');
  useLeaveGuard(isDirty && canEdit);
  if (!canEdit) return <ReadOnlyFields label={label}>{children}</ReadOnlyFields>;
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
      reasons={refusalReasonsOf(error)}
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
