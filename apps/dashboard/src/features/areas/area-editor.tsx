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
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import { Button, Field, LanguageFields, Select, Textarea, toast } from '@/ui';
import { aliasesOf, type AreaProblem, areaProblems, parentChoices } from './area-tree';
import { useRefusalWords } from './use-refusal-words';

type AreaEditorProps = {
  /** The area being edited, or undefined for a new one. */
  readonly area: StaffArea | undefined;
  readonly start: AreaWrite;
  readonly areas: readonly StaffArea[];
  readonly onDone: () => void;
};

const LIMIT = { limit: formatNumber(MAX_AREA_ALIASES) };

const ParentField = ({
  draft,
  areas,
  keepId,
  onChange,
}: {
  readonly draft: AreaWrite;
  readonly areas: readonly StaffArea[];
  /** The parent the saved area has now, offered even when archived. */
  readonly keepId: string | null;
  readonly onChange: (parentId: string) => void;
}) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const choices = parentChoices(areas, draft.kind, keepId);
  if (choices.length === 0) return null;
  return (
    <Field label={t('dashboardAreas.parent')}>
      {(control) => (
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
  const handlers = {
    onSuccess: () => {
      toast.success(t('dashboardAreas.saved'));
      onDone();
    },
    onError: (error: unknown) => {
      const why = refusalOf(error);
      setRefusal(why);
      if (why !== undefined) return;
      const isConflict = writeErrorOf(error) === 'conflict';
      toast.error(t(isConflict ? 'dashboardAreas.conflict' : 'dashboardAreas.failed'));
      // Read the areas again and close, so the next try starts from the newest version.
      if (!isConflict) return;
      void areas.refetch();
      onDone();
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
  return { save, isSaving: create.isPending || update.isPending, refusal };
};

/** Adds an area, or edits one, with the version read. Closes once it is saved. */
export const AreaEditor = ({ area, start, areas, onDone }: AreaEditorProps) => {
  const { t } = useTranslation();
  const { save, isSaving, refusal } = useAreaSave(area, onDone);
  const [draft, setDraft] = useState(start);
  const [aliases, setAliases] = useState(start.aliases.join('\n'));
  const [showProblems, setShowProblems] = useState(false);
  const written = { ...draft, aliases: aliasesOf(aliases) };
  const problems = areaProblems(written);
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
      <Button type="submit" isLoading={isSaving} className="self-start">
        {t('dashboardAreas.save')}
      </Button>
    </form>
  );
};
