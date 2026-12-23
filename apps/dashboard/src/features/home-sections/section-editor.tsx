'use client';

import { useSaveHomeSection } from '@uplink/api-client';
import type { HomeSectionWrite, StaffHomeSection } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { withText } from '@/lib/i18n-text';
import { Button, LanguageFields, toast } from '@/ui';
import { FilterFields } from './filter-fields';
import { ManualHouses } from './manual-houses';
import {
  addHouse,
  newSection,
  type SectionProblem,
  sectionProblems,
  writableSection,
} from './section-draft';
import { SectionFields } from './section-fields';
import { useWriteFailure } from './use-section-writes';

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

/** Adds a section, or edits one, with the version read. Closes once it is saved. */
export const SectionEditor = ({
  section,
  onDone,
}: {
  readonly section: StaffHomeSection | undefined;
  readonly onDone: () => void;
}) => {
  const { t } = useTranslation();
  const save = useSaveHomeSection();
  const onFailure = useWriteFailure(onDone);
  const [draft, setDraft] = useState<HomeSectionWrite>(() =>
    section ? writableSection(section) : newSection(),
  );
  const [showProblems, setShowProblems] = useState(false);
  const problems = sectionProblems(draft);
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
        save.mutate(
          {
            id: section?.id ?? null,
            request: { ...(section && { version: section.version }), section: draft },
          },
          {
            onSuccess: () => {
              toast.success(t('dashboardHomeSections.saved'));
              onDone();
            },
            onError: onFailure,
          },
        );
      }}
    >
      <LanguageFields
        legend={t('dashboardHomeSections.title')}
        labelFor={(language) => t('dashboardHomeSections.titleIn', { language })}
        value={draft.title}
        maxLength={TITLE_LENGTH}
        requiredError={
          showProblems && problems.includes('missingTitle')
            ? t('dashboardHomeSections.problems.missingTitle')
            : undefined
        }
        disabled={save.isPending}
        onChange={(locale, text) => {
          setDraft({ ...draft, title: withText(draft.title, locale, text) });
        }}
      />
      <SectionFields draft={draft} onChange={setDraft} />
      {draft.type === 'manual' && (
        <ManualHouses
          itemIds={draft.itemIds}
          onChange={(itemIds) => {
            setDraft({ ...draft, itemIds: [...itemIds] });
          }}
          onAdd={(id) => {
            const next = addHouse(draft, id);
            if (typeof next === 'string') return next;
            setDraft(next);
            return undefined;
          }}
        />
      )}
      {draft.filter !== null && (
        <FilterFields
          filter={draft.filter}
          onChange={(filter) => {
            setDraft({ ...draft, filter });
          }}
        />
      )}
      {/* The missing title is said at its field. */}
      {showProblems && <Problems problems={problems.filter((item) => item !== 'missingTitle')} />}
      <Button type="submit" isLoading={save.isPending} className="self-start">
        {t('dashboardHomeSections.save')}
      </Button>
    </form>
  );
};
