'use client';

import type { StaffLead } from '@uplink/contracts';
import { useDroppable } from '@dnd-kit/react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/ui';
import type { LeadColumn as Column } from './lead-board';
import { LeadCard } from './lead-card';

/** One status on the board, and a place to drop a lead. */
export const LeadColumn = ({
  column,
  onOpen,
}: {
  readonly column: Column;
  readonly onOpen: (lead: StaffLead) => void;
}) => {
  const { t } = useTranslation();
  const headingId = useId();
  const { ref, isDropTarget } = useDroppable({ id: column.status });
  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      className={cn(
        'flex w-72 shrink-0 flex-col gap-3 rounded-card border border-line bg-surface-2 p-3',
        isDropTarget && 'border-accent',
      )}
    >
      <header className="flex items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-body-strong">
          {t(`dashboardLeads.statuses.${column.status}`)}
        </h2>
        <span className="text-caption text-text-3">
          {t('dashboardLeads.count', { count: column.leads.length })}
        </span>
      </header>
      {column.leads.length === 0 ? (
        <p className="rounded-input border border-dashed border-line p-4 text-center text-caption text-text-3">
          {t('dashboardLeads.emptyColumn')}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {column.leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              onOpen={() => {
                onOpen(lead);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
};
