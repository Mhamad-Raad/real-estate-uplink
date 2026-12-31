'use client';

import { useCreateArea, useStaffAreas, useUpdateArea } from '@uplink/api-client';
import {
  AREA_NAME_LENGTH,
  type AreaWrite,
  MAX_AREA_ALIASES,
  pickText,
  type StaffArea,
} from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { withText } from '@/lib/i18n-text';
import { useKeptFocus } from '@/lib/use-kept-focus';
import { useLocale } from '@/lib/use-locale';
import { useReportChanges } from '@/lib/use-report-changes';
import { writeErrorOf } from '@/lib/write-error';
import {
  Button,
  Field,
  LanguageFields,
  ReloadNote,
  Select,
  Textarea,
  toast,
  useHoldSheet,
} from '@/ui';
import {
  aliasesOf,
  type AreaProblem,
  areaProblems,
  isSameArea,
  parentChoices,
  writableArea,
} from './area-tree';
import { useRefusalWords } from './use-refusal-words';

type AreaEditorProps = {
  /** The area being edited, or undefined for a new one. */
  readonly opened: StaffArea | undefined;
  readonly start: AreaWrite;
  readonly areas: readonly StaffArea[];
  readonly onDone: () => void;
  /** Told whether something typed is not saved yet; must be stable. */
  readonly onChanged: (hasChanges: boolean) => void;
};

const LIMIT = { limit: formatNumber(MAX_AREA_ALIASES) };

const ParentField = ({
  draft,
  areas,
  keepId,
  disabled,
  onChange,
}: {
  readonly draft: AreaWrite;
  readonly areas: readonly StaffArea[];
  /** The parent the saved area has now, offered even when archived. */
  readonly keepId: string | null;
  readonly disabled: boolean;
  readonly onChange: (parentId: string) => void;
}) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const choices = parentChoices(areas, draft.kind, keepId);
  if (choices.length === 0) return null;
  return (
    <Field label={t('dashboardAreas.parent')}>
      {(control) => (
        <fieldset disabled={disabled}>
          <Select
            {...control}
            placeholder={t('dashboardAreas.parent')}
            {...(draft.parentId !== null && { value: draft.parentId })}
            options={choices.map((choice) => ({
              value: choice.id,
              label: pickText(choice.name, locale),
            }))}
            onValueChange={onChange}
          />
        </fieldset>
      )}
    </Field>
  );
};

const Problems = ({ problems }: { readonly problems: readonly AreaProblem[] }) => {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
  return (
    <div role="status">
      <ul className="flex list-disc flex-col gap-1 ps-5 text-body text-danger">
        {problems.map((problem) => (
          <li key={problem}>{t(`dashboardAreas.problems.${problem}`, LIMIT)}</li>
        ))}
      </ul>
    </div>
  );
};

/** Sends a new area, or a changed one with the version read; `refusal` says why it was refused. */
const useAreaSave = (area: StaffArea | undefined, onDone: () => void) => {
  const { t } = useTranslation();
  const create = useCreateArea();
  const update = useUpdateArea();
  const areas = useStaffAreas();
  const refusalOf = useRefusalWords();
  const [refusal, setRefusal] = useState<string>();
  const [hasConflict, setHasConflict] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const handlers = {
    onSuccess: () => {
      toast.success(t('dashboardAreas.saved'));
      onDone();
    },
    onError: (error: unknown) => {
      const why = refusalOf(error);
      setRefusal(why);
      if (why !== undefined) return;
      if (writeErrorOf(error) !== 'conflict') {
        toast.error(t('dashboardAreas.failed'));
        return;
      }
      setHasConflict(true);
      // The list behind the sheet is old too, also when the sheet is closed without Reload.
      void areas.refetch();
    },
  };
  const save = (written: AreaWrite) => {
    setRefusal(undefined);
    if (area) {
      const request = { version: area.version, area: written };
      update.mutate({ id: area.id, request }, handlers);
    } else {
      create.mutate({ area: written }, handlers);
    }
  };
  /** Reads the areas again; resolves with this one, or undefined when that failed. */
  const reload = async () => {
    setIsReloading(true);
    const fresh = await areas.refetch();
    setIsReloading(false);
    // After a failed read the old areas are still there; they are not a fresh answer.
    const found = fresh.isSuccess ? fresh.data.find(({ id }) => id === area?.id) : undefined;
    if (found === undefined) toast.error(t('dashboardAreas.failed'));
    else {
      setHasConflict(false);
      setRefusal(undefined);
    }
    return found;
  };
  return {
    save,
    isSaving: create.isPending || update.isPending,
    refusal,
    hasConflict,
    reload,
    isReloading,
  };
};

/**
 * Adds an area, or edits one, with the version read. Closes once it is saved. When someone else
 * changed the area first, what was typed stays until the member reloads.
 */
export const AreaEditor = ({ opened, start, areas, onDone, onChanged }: AreaEditorProps) => {
  const { t } = useTranslation();
  // Changes only together with the draft, so an old text is never sent with a newer version.
  const [area, setArea] = useState(opened);
  const { save, isSaving, refusal, hasConflict, reload, isReloading } = useAreaSave(area, onDone);
  useHoldSheet(isSaving);
  const keepFocus = useKeptFocus(isSaving);
  const [draft, setDraft] = useState(start);
  const [aliases, setAliases] = useState(start.aliases.join('\n'));
  const [showProblems, setShowProblems] = useState(false);
  const written = { ...draft, aliases: aliasesOf(aliases) };
  const problems = areaProblems(written);
  useReportChanges(!isSameArea(written, area ? writableArea(area) : start), onChanged);
  const startOver = async () => {
    const fresh = await reload();
    if (fresh === undefined) return;
    const next = writableArea(fresh);
    setArea(fresh);
    setDraft(next);
    setAliases(next.aliases.join('\n'));
    setShowProblems(false);
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (problems.length > 0) {
          setShowProblems(true);
          return;
        }
        keepFocus();
        save(written);
      }}
    >
      <LanguageFields
        legend={t('dashboardAreas.name')}
        labelFor={(language) => t('dashboardAreas.nameIn', { language })}
        value={draft.name}
        maxLength={AREA_NAME_LENGTH}
        requiredError={
          showProblems && problems.includes('missingName')
            ? t('dashboardAreas.problems.missingName')
            : undefined
        }
        disabled={isSaving}
        onChange={(locale, text) => {
          setDraft({ ...draft, name: withText(draft.name, locale, text) });
        }}
      />
      <ParentField
        draft={draft}
        areas={areas.filter(({ id }) => id !== area?.id)}
        keepId={area?.parentId ?? null}
        disabled={isSaving}
        onChange={(parentId) => {
          setDraft({ ...draft, parentId });
        }}
      />
      <Field label={t('dashboardAreas.aliases')} hint={t('dashboardAreas.aliasesHint', LIMIT)}>
        {(control) => (
          <Textarea
            {...control}
            dir="auto"
            rows={4}
            value={aliases}
            disabled={isSaving}
            onChange={(event) => {
              setAliases(event.target.value);
            }}
          />
        )}
      </Field>
      {/* The missing name is said at its field. */}
      {showProblems && <Problems problems={problems.filter((item) => item !== 'missingName')} />}
      {refusal !== undefined && (
        <p role="alert" className="text-body text-danger">
          {refusal}
        </p>
      )}
      {hasConflict && (
        <ReloadNote
          title={t('dashboardAreas.conflictTitle')}
          body={t('dashboardAreas.conflictBody')}
          reloadLabel={t('dashboardAreas.reload')}
          isReloading={isReloading}
          onReload={() => {
            void startOver();
          }}
        />
      )}
      <Button type="submit" isLoading={isSaving || isReloading} className="self-start">
        {t('dashboardAreas.save')}
      </Button>
    </form>
  );
};
