'use client';

import { useStaffLead, useUpdateLead } from '@uplink/api-client';
import {
  LEAD_LIMITS,
  type LeadStatus,
  leadStatusSchema,
  pickText,
  type StaffLead,
  type UpdateLeadRequest,
} from '@uplink/contracts';
import { formatDate, formatPhone, isolateLtr, LOCALE_NAMES } from '@uplink/i18n';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMembers } from '@/lib/directory';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import {
  AssigneeSelect,
  Button,
  ErrorState,
  Field,
  LoadingRows,
  Select,
  Textarea,
  toast,
} from '@/ui';
import { leadUpdate } from './lead-board';

const Fact = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-caption text-text-3">{label}</dt>
    <dd className="text-body">{children}</dd>
  </div>
);

const Facts = ({ lead }: { readonly lead: StaffLead }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <dl className="grid grid-cols-2 gap-4">
      <Fact label={t('dashboardLeads.house')}>
        <span className="font-mono">{isolateLtr(lead.listing.code)}</span>{' '}
        <span dir="auto">{pickText(lead.listing.title, locale)}</span>
      </Fact>
      <Fact label={t('dashboardLeads.channel')}>
        {t(`dashboardLeads.channels.${lead.channel}`)}
      </Fact>
      {lead.name !== undefined && (
        <Fact label={t('dashboardLeads.customer')}>
          <span dir="auto">{lead.name}</span>
        </Fact>
      )}
      {lead.phone !== undefined && (
        <Fact label={t('dashboardLeads.phone')}>
          <a href={`tel:${lead.phone}`} className="text-accent underline-offset-4 hover:underline">
            {formatPhone(lead.phone)}
          </a>
        </Fact>
      )}
      {lead.preferredTime !== undefined && (
        <Fact label={t('dashboardLeads.bestTime')}>
          {t(`dashboardLeads.times.${lead.preferredTime}`)}
        </Fact>
      )}
      <Fact label={t('dashboardLeads.language')}>
        <span lang={lead.locale}>{LOCALE_NAMES[lead.locale]}</span>
      </Fact>
      <Fact label={t('dashboardLeads.received')}>
        {formatDate(new Date(lead.createdAt), locale)}
      </Fact>
    </dl>
  );
};

/** Sends one change with the version read; a conflict reloads the lead and says so. */
const useSend = (lead: StaffLead, refetch: () => unknown) => {
  const { t } = useTranslation();
  const update = useUpdateLead(lead.id);
  const send = (request: UpdateLeadRequest) => {
    update.mutate(request, {
      onSuccess: () => toast.success(t('dashboardLeads.saved')),
      onError: (error) => {
        const isConflict = writeErrorOf(error) === 'conflict';
        toast.error(t(isConflict ? 'dashboardLeads.conflict' : 'dashboardLeads.failed'));
        if (isConflict) void refetch();
      },
    });
  };
  return { send, isPending: update.isPending };
};

const Notes = ({ lead, isSaving, onSend }: EditProps) => {
  const { t } = useTranslation();
  const [notes, setNotes] = useState(lead.notes ?? '');
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(leadUpdate(lead, { notes }));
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
      <Button
        type="submit"
        variant="secondary"
        isLoading={isSaving}
        disabled={notes.trim() === (lead.notes ?? '')}
        className="self-start"
      >
        {t('dashboardLeads.saveNotes')}
      </Button>
    </form>
  );
};

type EditProps = {
  readonly lead: StaffLead;
  readonly isSaving: boolean;
  readonly onSend: (request: UpdateLeadRequest) => void;
};

const Edit = ({ lead, isSaving, onSend }: EditProps) => {
  const { t } = useTranslation();
  const { choicesFor } = useMembers();
  // One change at a time: each one needs the version the last one returned.
  return (
    <fieldset disabled={isSaving} className="flex min-w-0 flex-col gap-6">
      <Field label={t('dashboardLeads.status')}>
        {(control) => (
          <Select<LeadStatus>
            {...control}
            placeholder={t(`dashboardLeads.statuses.${lead.status}`)}
            value={lead.status}
            options={leadStatusSchema.options.map((status) => ({
              value: status,
              label: t(`dashboardLeads.statuses.${status}`),
            }))}
            onValueChange={(status) => {
              onSend(leadUpdate(lead, { status }));
            }}
          />
        )}
      </Field>
      <AssigneeSelect
        label={t('dashboardLeads.assignee')}
        nobody={t('dashboardLeads.nobody')}
        members={choicesFor(lead.assignedTo)}
        value={lead.assignedTo}
        onChange={(assignedTo) => {
          onSend(leadUpdate(lead, { assignedTo }));
        }}
      />
      {/* Not keyed by version: a status or assignee change must not wipe notes being typed. */}
      <Notes lead={lead} isSaving={isSaving} onSend={onSend} />
    </fieldset>
  );
};

const ReadOnly = ({ lead }: { readonly lead: StaffLead }) => {
  const { t } = useTranslation();
  const { nameOf } = useMembers();
  return (
    <>
      <dl className="grid grid-cols-2 gap-4">
        <Fact label={t('dashboardLeads.status')}>
          {t(`dashboardLeads.statuses.${lead.status}`)}
        </Fact>
        <Fact label={t('dashboardLeads.assignee')}>
          {nameOf(lead.assignedTo) ?? t('dashboardLeads.nobody')}
        </Fact>
      </dl>
      {lead.notes !== undefined && (
        <Fact label={t('dashboardLeads.notes')}>
          <span dir="auto" className="whitespace-pre-line">
            {lead.notes}
          </span>
        </Fact>
      )}
      <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
        {t('dashboardLeads.readOnly')}
      </p>
    </>
  );
};

const Loaded = ({
  lead,
  refetch,
}: {
  readonly lead: StaffLead;
  readonly refetch: () => unknown;
}) => {
  const canEdit = useCan('handleInbox');
  const { send, isPending } = useSend(lead, refetch);
  return (
    <div className="flex flex-col gap-6">
      <Facts lead={lead} />
      {canEdit ? <Edit lead={lead} isSaving={isPending} onSend={send} /> : <ReadOnly lead={lead} />}
    </div>
  );
};

/** One lead: who reached us about which house, and where it stands. */
export const LeadDetail = ({ id }: { readonly id: string }) => {
  const lead = useStaffLead(id);
  if (lead.isPending) return <LoadingRows rows={8} />;
  if (lead.data === undefined) return <ErrorState onRetry={() => void lead.refetch()} />;
  return <Loaded lead={lead.data} refetch={lead.refetch} />;
};
