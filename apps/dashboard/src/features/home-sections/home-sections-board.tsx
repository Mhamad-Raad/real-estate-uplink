'use client';

import { useHomeSections } from '@uplink/api-client';
import { pickText, type StaffHomeSection } from '@uplink/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { Button, EmptyState, ErrorState, LoadingRows, Sheet } from '@/ui';
import { SectionEditor } from './section-editor';
import { SectionList } from './section-list';

/** Which sheet is open: a new section, or one being edited. */
type Editing = { readonly section: StaffHomeSection | undefined } | undefined;

/** The home screen of the app, section by section. */
export const HomeSectionsBoard = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  const canEdit = useCan('editHome');
  const sections = useHomeSections();
  const [editing, setEditing] = useState<Editing>();
  const [hasChanges, setHasChanges] = useState(false);
  const close = () => {
    setEditing(undefined);
  };
  const body = () => {
    if (sections.isPending) return <LoadingRows />;
    if (sections.data === undefined) return <ErrorState onRetry={() => void sections.refetch()} />;
    if (sections.data.length === 0) {
      return (
        <EmptyState
          title={t('dashboardHomeSections.emptyTitle')}
          body={t('dashboardHomeSections.emptyBody')}
        />
      );
    }
    return (
      <SectionList
        sections={sections.data.toSorted((a, b) => a.sortOrder - b.sortOrder)}
        canEdit={canEdit}
        onEdit={(section) => {
          setEditing({ section });
        }}
      />
    );
  };
  const title = editing?.section
    ? t('dashboardHomeSections.editTitle', { title: pickText(editing.section.title, locale) })
    : t('dashboardHomeSections.newTitle');
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? (
        <Button
          className="self-start"
          onClick={() => {
            setEditing({ section: undefined });
          }}
        >
          <Plus aria-hidden className="size-4" />
          {t('dashboardHomeSections.add')}
        </Button>
      ) : (
        <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardHomeSections.readOnly')}
        </p>
      )}
      {body()}
      <Sheet
        open={editing !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
        title={title}
        hasChanges={hasChanges}
      >
        {editing && (
          <SectionEditor
            key={editing.section?.id ?? 'new'}
            opened={editing.section}
            onDone={close}
            onChanged={setHasChanges}
          />
        )}
      </Sheet>
    </div>
  );
};
