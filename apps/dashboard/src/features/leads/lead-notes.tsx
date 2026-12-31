'use client';

import { useStaffLead } from '@uplink/api-client';
import { LEAD_LIMITS, type StaffLead, type UpdateLeadRequest } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKeptFocus } from '@/lib/use-kept-focus';
import { useReportChanges } from '@/lib/use-report-changes';
import { Button, Field, ReloadNote, Textarea, toast } from '@/ui';
import { leadUpdate } from './lead-board';

type LeadNotesProps = {
  readonly lead: StaffLead;
  readonly isSaving: boolean;
  /** `onConflict` replaces the usual message when someone else changed the lead first. */
  readonly onSend: (request: UpdateLeadRequest, onConflict: () => void) => void;
  /** Told whether something typed is not saved yet; must be stable. */
  readonly onChanged: (hasChanges: boolean) => void;
};

const notesOf = (lead: StaffLead) => lead.notes ?? '';

/**
 * The notes being typed, and the lead they started from. A newer lead takes its place while that
 * loses nothing: its notes are the same, or nothing is typed. Otherwise it is a conflict, and a
 * save still sends the old version, so it can never erase someone else's notes.
 */
const useNotesDraft = (lead: StaffLead) => {
  const [base, setBase] = useState(lead);
  const [notes, setNotes] = useState(notesOf(lead));
  const startFrom = (newer: StaffLead) => {
    setBase(newer);
    setNotes(notesOf(newer));
  };
  const typed = notes.trim();
  const isNewer = lead.version !== base.version;
  const hasSameNotes = notesOf(lead) === notesOf(base);
  const losesNothing = typed === notesOf(base) || typed === notesOf(lead);
  if (isNewer && hasSameNotes) setBase(lead);
  else if (isNewer && losesNothing) startFrom(lead);
  return {
    base,
    notes,
    setNotes,
    hasConflict: isNewer && !hasSameNotes && !losesNothing,
    startOver: () => {
      startFrom(lead);
    },
  };
};

/** The team's notes on a lead. What is typed stays until it is saved or theirs are loaded. */
export const LeadNotes = ({ lead, isSaving, onSend, onChanged }: LeadNotesProps) => {
  const { t } = useTranslation();
  const { refetch } = useStaffLead(lead.id);
  const { base, notes, setNotes, hasConflict, startOver } = useNotesDraft(lead);
  const hasChanges = notes.trim() !== notesOf(base);
  useReportChanges(hasChanges, onChanged);
  const keepFocus = useKeptFocus(isSaving);
  /** Changed notes show the reload note; anything else they changed only needs a second try. */
  const explainConflict = async () => {
    // The refused save has started this read already; join it.
    const fresh = await refetch({ cancelRefetch: false });
    if (!fresh.isSuccess) toast.error(t('dashboardLeads.failed'));
    else if (notesOf(fresh.data) === notesOf(base)) toast.error(t('dashboardLeads.conflict'));
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        keepFocus();
        onSend(leadUpdate(base, { notes }), () => {
          void explainConflict();
        });
      }}
    >
      <Field label={t('dashboardLeads.notes')} hint={t('dashboardLeads.notesHint')}>
        {(control) => (
          <Textarea
            {...control}
            dir="auto"
            maxLength={LEAD_LIMITS.notes}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
            }}
          />
        )}
      </Field>
      {hasConflict && (
        <ReloadNote
          title={t('dashboardLeads.notesConflictTitle')}
          body={t('dashboardLeads.notesConflictBody')}
          reloadLabel={t('dashboardLeads.reload')}
          onReload={startOver}
        />
      )}
      <Button
        type="submit"
        variant="secondary"
        isLoading={isSaving}
        disabled={!hasChanges}
        className="self-start"
      >
        {t('dashboardLeads.saveNotes')}
      </Button>
    </form>
  );
};
