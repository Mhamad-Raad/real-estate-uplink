'use client';

import { useSetAreaArchived } from '@uplink/api-client';
import type { StaffArea } from '@uplink/contracts';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { writeErrorOf } from '@/lib/write-error';
import { Button, Dialog, toast } from '@/ui';
import { useRefusalWords } from './use-refusal-words';

type Named = { readonly area: StaffArea; readonly name: string };

const wordsFor = (area: StaffArea) =>
  area.archivedAt === null ? 'dashboardAreas.archive' : 'dashboardAreas.restore';

/** Asks first, then sends the change with the version read; the question stays open while it runs. */
const useArchiveQuestion = ({ area, name }: Named, onConflict: () => void) => {
  const { t } = useTranslation();
  const change = useSetAreaArchived();
  // The area as it was when the question opened: the list behind it changes before it closes.
  const [asked, setAsked] = useState<Named>();
  const setOpen = (isOpen: boolean) => {
    if (change.isPending) return;
    change.reset();
    setAsked(isOpen ? { area, name } : undefined);
  };
  const confirm = ({ area: subject }: Named) => {
    const request = { version: subject.version, archived: subject.archivedAt === null };
    change.mutate(
      { id: subject.id, request },
      {
        onSuccess: () => {
          toast.success(t(`${wordsFor(subject)}.done`));
          setAsked(undefined);
        },
        onError: (error) => {
          if (writeErrorOf(error) !== 'conflict') return;
          // Read the areas again and close, so the next try starts from the newest version.
          toast.error(t('dashboardAreas.conflict'));
          onConflict();
          setAsked(undefined);
        },
      },
    );
  };
  return { asked, setOpen, confirm, isPending: change.isPending, error: change.error };
};

/** Archives an area, or brings an archived one back, after asking. */
export const ArchiveArea = ({
  area,
  name,
  onConflict,
}: Named & { readonly onConflict: () => void }) => {
  const { t } = useTranslation();
  const refusalOf = useRefusalWords();
  const { asked, setOpen, confirm, isPending, error } = useArchiveQuestion(
    { area, name },
    onConflict,
  );
  const shown = asked ?? { area, name };
  const Icon = area.archivedAt === null ? Archive : ArchiveRestore;
  return (
    <Dialog
      open={asked !== undefined}
      onOpenChange={setOpen}
      trigger={
        <Button variant="ghost" size="icon" aria-label={t(`${wordsFor(area)}.label`, { name })}>
          <Icon aria-hidden className="size-4" />
        </Button>
      }
      title={t(`${wordsFor(shown.area)}.title`, { name: shown.name })}
      description={t(`${wordsFor(shown.area)}.body`)}
    >
      {error !== null && (
        <p role="alert" className="text-body text-danger">
          {refusalOf(error) ?? t('dashboardAreas.failed')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button
          variant="ghost"
          disabled={isPending}
          onClick={() => {
            setOpen(false);
          }}
        >
          {t('actions.cancel')}
        </Button>
        <Button
          isLoading={isPending}
          onClick={() => {
            confirm(shown);
          }}
        >
          {t(`${wordsFor(shown.area)}.confirm`)}
        </Button>
      </div>
    </Dialog>
  );
};
