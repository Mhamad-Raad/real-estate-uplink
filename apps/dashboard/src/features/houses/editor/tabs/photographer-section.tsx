'use client';

import { useAssignPhotographer, useHousePhotographers } from '@uplink/api-client';
import type { HousePhotographer, StaffListing } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { ErrorState, Field, Select, Skeleton, toast } from '@/ui';
import { refusalReasonsOf, saveTroubleOf } from '../form/refusal';
import type { Reload } from '../form/use-listing-form';

const NOBODY = 'nobody';

type SectionProps = { readonly listing: StaffListing; readonly onReload: Reload };

/** Why the last choice was not saved, in words. */
const useTroubleWords = () => {
  const { t } = useTranslation();
  return (error: unknown): string => {
    const [reason] = refusalReasonsOf(error);
    if (reason !== undefined) return t(`dashboardHouses.errors.${reason}`);
    const trouble = saveTroubleOf(error);
    if (trouble === 'conflict') return t('dashboardHouses.statusBar.conflict');
    return t(`dashboardHouses.save.${trouble === 'forbidden' ? 'forbidden' : 'failed'}`);
  };
};

/**
 * Saves a choice at once. When someone saved something else of the house first, it goes onto
 * their house; when they changed the photographer, theirs stays and the person is told, unless
 * both chose the same one.
 */
const useAssigning = ({ listing, onReload }: SectionProps) => {
  const { t } = useTranslation();
  const troubleWords = useTroubleWords();
  const assign = useAssignPhotographer(listing.id);
  const [picked, setPicked] = useState<{ readonly id: string | null } | null>(null);
  const [trouble, setTrouble] = useState<{ readonly id: string | null; readonly words: string }>();

  const save = async (photographerId: string | null) => {
    try {
      await assign.mutateAsync({ version: listing.version, photographerId });
    } catch (error) {
      if (saveTroubleOf(error) !== 'conflict') throw error;
      const fresh = await onReload();
      if (fresh === undefined) throw new Error('The house could not be read', { cause: error });
      if (fresh.photographerId === photographerId) return;
      if (fresh.photographerId !== listing.photographerId) throw error;
      await assign.mutateAsync({ version: fresh.version, photographerId });
    }
  };

  const pick = async (id: string | null) => {
    if (picked !== null || id === listing.photographerId) return;
    setPicked({ id });
    setTrouble(undefined);
    try {
      await save(id);
      toast.success(t('dashboardHouses.photographer.saved'));
    } catch (error) {
      setTrouble({ id, words: troubleWords(error) });
    } finally {
      setPicked(null);
    }
  };
  const isSaving = picked !== null;
  const current = isSaving ? picked.id : listing.photographerId;
  // A choice whose answer was lost shows up once the house is read again: then nothing is wrong.
  const troubleShown = trouble?.id === listing.photographerId ? undefined : trouble?.words;
  return { current, isSaving, trouble: troubleShown, pick };
};

const PhotographerChoice = ({
  photographers,
  ...section
}: SectionProps & { readonly photographers: readonly HousePhotographer[] }) => {
  const { t } = useTranslation();
  const { current, isSaving, trouble, pick } = useAssigning(section);
  const isGone = photographers.some(({ id, isAvailable }) => id === current && !isAvailable);
  const hint = t(`dashboardHouses.photographer.${isGone ? 'unavailable' : 'hint'}`);
  return (
    <>
      <Field
        label={t('dashboardHouses.photographer.label')}
        hint={hint}
        {...(trouble !== undefined && { error: trouble })}
      >
        {(control) => (
          <Select
            {...control}
            isBusy={isSaving}
            placeholder={t('dashboardHouses.photographer.nobody')}
            value={current ?? NOBODY}
            options={[
              { value: NOBODY, label: t('dashboardHouses.photographer.nobody') },
              ...photographers.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            onValueChange={(next) => {
              void pick(next === NOBODY ? null : next);
            }}
          />
        )}
      </Field>
      {/* Always there, so screen readers hear it, and as tall as its words, so the form stays put. */}
      <p role="status" className="mt-2 min-h-5 text-caption text-text-2">
        {isSaving && t('dashboardHouses.photographer.saving')}
      </p>
    </>
  );
};

/** Who photographs the house. Saved on its own, apart from the form under it. */
export const PhotographerSection = (section: SectionProps) => {
  const { t } = useTranslation();
  const canPick = useCan('editHouses');
  const { listing } = section;
  const { data, isPending, refetch } = useHousePhotographers(listing);
  const ownName = data?.find(({ id }) => id === listing.photographerId)?.name;
  const label = t('dashboardHouses.photographer.label');
  const content = () => {
    if (isPending) return <Skeleton className="h-11 w-full" />;
    if (data === undefined) return <ErrorState onRetry={() => void refetch()} />;
    if (canPick) return <PhotographerChoice {...section} photographers={data} />;
    return (
      <>
        <p className="text-caption text-text-2">{label}</p>
        <p className="mt-2 text-body">{ownName ?? t('dashboardHouses.photographer.nobody')}</p>
      </>
    );
  };
  return (
    <section aria-label={label} className="rounded-card border border-line bg-surface p-5">
      <div className="max-w-md">{content()}</div>
    </section>
  );
};
