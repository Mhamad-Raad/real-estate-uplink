'use client';

import { useHomeSections, useSaveHomeSection } from '@uplink/api-client';
import type { HomeSectionWrite, StaffHomeSection } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { withText } from '@/lib/i18n-text';
import { useKeptFocus } from '@/lib/use-kept-focus';
import { useReportChanges } from '@/lib/use-report-changes';
import { writeErrorOf } from '@/lib/write-error';
import { Button, LanguageFields, ReloadNote, toast, useHoldSheet } from '@/ui';
import { FilterFields } from './filter-fields';
import { ManualHouses } from './manual-houses';
import {
  addHouse,
  isSameSection,
  newSection,
  type SectionProblem,
  sectionProblems,
  writableSection,
} from './section-draft';
import { SectionFields } from './section-fields';

const TITLE_LENGTH = 60;

const Problems = ({ problems }: { readonly problems: readonly SectionProblem[] }) => {
  const { t } = useTranslation();
  if (problems.length === 0) return null;
  return (
    <div role="status">
      <ul className="flex list-disc flex-col gap-1 ps-5 text-body text-danger">
        {problems.map((problem) => (
          <li key={problem}>{t(`dashboardHomeSections.problems.${problem}`)}</li>
        ))}
      </ul>
    </div>
  );
};

/** Sends the section with the version read; after a conflict it waits for a reload. */
const useSectionSave = (section: StaffHomeSection | undefined, onDone: () => void) => {
  const { t } = useTranslation();
  const save = useSaveHomeSection();
  const sections = useHomeSections();
  const [hasConflict, setHasConflict] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const send = (written: HomeSectionWrite) => {
    save.mutate(
      {
        id: section?.id ?? null,
        request: { ...(section && { version: section.version }), section: written },
      },
      {
        onSuccess: () => {
          toast.success(t('dashboardHomeSections.saved'));
          onDone();
        },
        onError: (error) => {
          if (writeErrorOf(error) !== 'conflict') {
            toast.error(t('dashboardHomeSections.failed'));
            return;
          }
          setHasConflict(true);
          // The list behind the sheet is old too, also when the sheet is closed without Reload.
          void sections.refetch();
        },
      },
    );
  };
  /** Reads the sections again; resolves with this one, or undefined when that failed. */
  const reload = async () => {
    setIsReloading(true);
    const fresh = await sections.refetch();
    setIsReloading(false);
    // After a failed read the old sections are still there; they are not a fresh answer.
    const found = fresh.isSuccess ? fresh.data.find(({ id }) => id === section?.id) : undefined;
    if (found === undefined) toast.error(t('dashboardHomeSections.failed'));
    else setHasConflict(false);
    return found;
  };
  return { send, isSaving: save.isPending, hasConflict, reload, isReloading };
};

type DraftProps = {
  readonly draft: HomeSectionWrite;
  readonly onChange: (draft: HomeSectionWrite) => void;
};

const DraftFields = ({
  draft,
  onChange,
  isTitleMissing,
}: DraftProps & { readonly isTitleMissing: boolean }) => {
  const { t } = useTranslation();
  return (
    <>
      <LanguageFields
        legend={t('dashboardHomeSections.title')}
        labelFor={(language) => t('dashboardHomeSections.titleIn', { language })}
        value={draft.title}
        maxLength={TITLE_LENGTH}
        requiredError={
          isTitleMissing ? t('dashboardHomeSections.problems.missingTitle') : undefined
        }
        onChange={(locale, text) => {
          onChange({ ...draft, title: withText(draft.title, locale, text) });
        }}
      />
      <SectionFields draft={draft} onChange={onChange} />
      {draft.type === 'manual' && (
        <ManualHouses
          itemIds={draft.itemIds}
          onChange={(itemIds) => {
            onChange({ ...draft, itemIds: [...itemIds] });
          }}
          onAdd={(id) => {
            const next = addHouse(draft, id);
            if (typeof next === 'string') return next;
            onChange(next);
            return undefined;
          }}
        />
      )}
      {draft.filter !== null && (
        <FilterFields
          filter={draft.filter}
          onChange={(filter) => {
            onChange({ ...draft, filter });
          }}
        />
      )}
    </>
  );
};

/**
 * Adds a section, or edits one, with the version read. Closes once it is saved. When someone else
 * changed the section first, what was typed stays until the member reloads.
 */
export const SectionEditor = ({
  opened,
  onDone,
  onChanged,
}: {
  /** The section being edited, or undefined for a new one. */
  readonly opened: StaffHomeSection | undefined;
  readonly onDone: () => void;
  /** Told whether something typed is not saved yet; must be stable. */
  readonly onChanged: (hasChanges: boolean) => void;
}) => {
  const { t } = useTranslation();
  // Changes only together with the draft, so an old text is never sent with a newer version.
  const [section, setSection] = useState(opened);
  const { send, isSaving, hasConflict, reload, isReloading } = useSectionSave(section, onDone);
  useHoldSheet(isSaving);
  const keepFocus = useKeptFocus(isSaving);
  const [draft, setDraft] = useState(() => (opened ? writableSection(opened) : newSection()));
  const saved = section ? writableSection(section) : newSection();
  useReportChanges(!isSameSection(draft, saved), onChanged);
  const [showProblems, setShowProblems] = useState(false);
  const problems = sectionProblems(draft);
  const startOver = async () => {
    const fresh = await reload();
    if (fresh === undefined) return;
    setSection(fresh);
    setDraft(writableSection(fresh));
    setShowProblems(false);
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (problems.length > 0) setShowProblems(true);
        else {
          keepFocus();
          send(draft);
        }
      }}
    >
      <fieldset disabled={isSaving} className="flex min-w-0 flex-col gap-6">
        <DraftFields
          draft={draft}
          onChange={setDraft}
          isTitleMissing={showProblems && problems.includes('missingTitle')}
        />
      </fieldset>
      {/* The missing title is said at its field. */}
      {showProblems && <Problems problems={problems.filter((item) => item !== 'missingTitle')} />}
      {hasConflict && (
        <ReloadNote
          title={t('dashboardHomeSections.conflictTitle')}
          body={t('dashboardHomeSections.conflictBody')}
          reloadLabel={t('dashboardHomeSections.reload')}
          isReloading={isReloading}
          onReload={() => {
            void startOver();
          }}
        />
      )}
      {/* Outside the fieldset: switching it off would throw the keyboard focus out of it. */}
      <Button type="submit" isLoading={isSaving || isReloading} className="self-start">
        {t('dashboardHomeSections.save')}
      </Button>
    </form>
  );
};
