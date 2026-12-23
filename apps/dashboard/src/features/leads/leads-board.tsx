'use client';

import { Accessibility } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { useStaffLeads } from '@uplink/api-client';
import {
  type LeadChannel,
  leadChannelSchema,
  type StaffLead,
  type StaffLeadQuery,
} from '@uplink/contracts';
import { isolateLtr } from '@uplink/i18n';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMembers } from '@/lib/directory';
import { Button, EmptyState, ErrorState, Field, LoadingRows, Select, Sheet } from '@/ui';
import { leadColumns, statusOfTarget } from './lead-board';
import { LeadColumn } from './lead-column';
import { LeadDetail } from './lead-detail';

type AccessibilityOptions = NonNullable<ConstructorParameters<typeof Accessibility>[1]>;

const ALL = 'all';

/** Announcements and instructions for moving a lead with the keyboard, in our words. */
const useAccessibility = (leads: readonly StaffLead[]) => {
  const { t } = useTranslation();
  const codeOf = (id: unknown) => {
    const lead = leads.find((item) => item.id === id);
    return lead ? isolateLtr(lead.listing.code) : '';
  };
  const statusName = (id: unknown) => {
    const status = statusOfTarget(id);
    return status === undefined ? undefined : t(`dashboardLeads.statuses.${status}`);
  };
  const options: AccessibilityOptions = {
    screenReaderInstructions: { draggable: t('dashboardLeads.dragHelp') },
    announcements: {
      dragstart: ({ operation: { source } }) =>
        source ? t('dashboardLeads.picked', { code: codeOf(source.id) }) : undefined,
      dragover: ({ operation: { target } }) => {
        const status = statusName(target?.id);
        return status === undefined ? undefined : t('dashboardLeads.over', { status });
      },
      dragend: ({ operation: { target }, canceled }) => {
        const status = statusName(target?.id);
        return canceled || status === undefined
          ? t('dashboardLeads.cancelled')
          : t('dashboardLeads.dropped', { status });
      },
    },
  };
  return Accessibility.configure(options);
};

const Filters = ({
  query,
  onChange,
}: {
  readonly query: StaffLeadQuery;
  readonly onChange: (query: StaffLeadQuery) => void;
}) => {
  const { t } = useTranslation();
  const { active } = useMembers();
  return (
    <div className="flex flex-wrap gap-4">
      <div className="w-60">
        <Field label={t('dashboardLeads.channelFilter')}>
          {(control) => (
            <Select<LeadChannel | typeof ALL>
              {...control}
              placeholder={t('dashboardLeads.allChannels')}
              value={query.channel ?? ALL}
              options={[
                { value: ALL, label: t('dashboardLeads.allChannels') },
                ...leadChannelSchema.options.map((channel) => ({
                  value: channel,
                  label: t(`dashboardLeads.channels.${channel}`),
                })),
              ]}
              onValueChange={(channel) => {
                onChange({
                  ...(query.assignedTo !== undefined && { assignedTo: query.assignedTo }),
                  ...(channel !== ALL && { channel }),
                });
              }}
            />
          )}
        </Field>
      </div>
      <div className="w-60">
        <Field label={t('dashboardLeads.assigneeFilter')}>
          {(control) => (
            <Select
              {...control}
              placeholder={t('dashboardLeads.everyone')}
              value={query.assignedTo ?? ALL}
              options={[
                { value: ALL, label: t('dashboardLeads.everyone') },
                ...active.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              onValueChange={(assignedTo) => {
                onChange({
                  ...(query.channel !== undefined && { channel: query.channel }),
                  ...(assignedTo !== ALL && { assignedTo }),
                });
              }}
            />
          )}
        </Field>
      </div>
    </div>
  );
};

const Board = ({
  leads,
  onOpen,
}: {
  readonly leads: readonly StaffLead[];
  readonly onOpen: (lead: StaffLead) => void;
}) => {
  const { t } = useTranslation();
  const accessibility = useAccessibility(leads);
  const columns = useMemo(() => leadColumns(leads), [leads]);
  return (
    <DragDropProvider plugins={(defaults) => [...defaults, accessibility]}>
      <div
        role="region"
        aria-label={t('dashboardLeads.board')}
        tabIndex={0}
        className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2"
      >
        {columns.map((column) => (
          <LeadColumn key={column.status} column={column} onOpen={onOpen} />
        ))}
      </div>
    </DragDropProvider>
  );
};

/** Every lead by status. A lead moves by drag, by keyboard, or by its status in the panel. */
export const LeadsBoard = () => {
  const { t } = useTranslation();
  const [query, setQuery] = useState<StaffLeadQuery>({});
  const [open, setOpen] = useState<Pick<StaffLead, 'id' | 'listing'>>();
  const leads = useStaffLeads(query);
  const rows = leads.data?.pages.flatMap(({ items }) => items) ?? [];
  const body = () => {
    if (leads.isPending) return <LoadingRows />;
    if (leads.isError) return <ErrorState onRetry={() => void leads.refetch()} />;
    if (rows.length === 0) {
      return (
        <EmptyState title={t('dashboardLeads.emptyTitle')} body={t('dashboardLeads.emptyBody')} />
      );
    }
    return (
      <Board
        leads={rows}
        onOpen={(lead) => {
          setOpen(lead);
        }}
      />
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <Filters query={query} onChange={setQuery} />
      {body()}
      {leads.hasNextPage && (
        <Button
          variant="secondary"
          className="self-center"
          isLoading={leads.isFetchingNextPage}
          onClick={() => void leads.fetchNextPage()}
        >
          {t('dashboardLeads.more')}
        </Button>
      )}
      <Sheet
        open={open !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOpen(undefined);
        }}
        title={open ? t('dashboardLeads.detailTitle', { code: isolateLtr(open.listing.code) }) : ''}
      >
        {open && <LeadDetail id={open.id} />}
      </Sheet>
    </div>
  );
};
