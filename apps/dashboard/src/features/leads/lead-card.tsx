'use client';

import { useUpdateLead } from '@uplink/api-client';
import { pickText, type StaffLead } from '@uplink/contracts';
import { formatDate, isolateLtr } from '@uplink/i18n';
import { useDragDropMonitor, useDraggable } from '@dnd-kit/react';
import { GripVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMembers } from '@/lib/directory';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import { cn, focusRing, toast } from '@/ui';
import { leadUpdate, statusOfTarget } from './lead-board';

/** Moves the lead when it is dropped on another column. */
const useMoveOnDrop = (lead: StaffLead) => {
  const { t } = useTranslation();
  const update = useUpdateLead(lead.id);
  useDragDropMonitor({
    onDragEnd: ({ operation: { source, target }, canceled }) => {
      const status = statusOfTarget(target?.id);
      if (canceled || source?.id !== lead.id || status === undefined || status === lead.status) {
        return;
      }
      update.mutate(leadUpdate(lead, { status }), {
        onSuccess: () => {
          toast.success(
            t('dashboardLeads.moved', { status: t(`dashboardLeads.statuses.${status}`) }),
          );
        },
        onError: (error) => {
          toast.error(
            t(
              writeErrorOf(error) === 'conflict'
                ? 'dashboardLeads.conflict'
                : 'dashboardLeads.failed',
            ),
          );
        },
      });
    },
  });
  return update.isPending;
};

type CardProps = { readonly lead: StaffLead; readonly onOpen: () => void };

const CARD = 'flex items-start gap-1 rounded-input border border-line bg-surface p-1';

const Summary = ({ lead, onOpen }: CardProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { nameOf } = useMembers();
  const code = isolateLtr(lead.listing.code);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('dashboardLeads.open', { code })}
      className={cn(
        'flex min-h-11 min-w-0 flex-1 flex-col items-start gap-1 rounded-chip px-2 py-1.5 text-start hover:bg-surface-2',
        focusRing,
      )}
    >
      <span className="font-mono text-caption text-text-3">{code}</span>
      <span className="line-clamp-2 text-body" dir="auto">
        {pickText(lead.listing.title, locale)}
      </span>
      <span className="text-caption text-text-2">
        {t(`dashboardLeads.channels.${lead.channel}`)} ·{' '}
        {formatDate(new Date(lead.createdAt), locale)}
      </span>
      <span className="text-caption text-text-3" dir="auto">
        {nameOf(lead.assignedTo) ?? t('dashboardLeads.nobody')}
      </span>
    </button>
  );
};

const MovableCard = ({ lead, onOpen }: CardProps) => {
  const { t } = useTranslation();
  const { ref, handleRef, isDragging } = useDraggable({ id: lead.id });
  const isMoving = useMoveOnDrop(lead);
  return (
    <li
      ref={ref}
      aria-busy={isMoving || undefined}
      className={cn(CARD, (isDragging || isMoving) && 'opacity-70')}
    >
      <button
        ref={handleRef}
        type="button"
        disabled={isMoving}
        aria-label={t('dashboardLeads.drag', { code: isolateLtr(lead.listing.code) })}
        className={cn(
          'flex size-11 shrink-0 cursor-grab items-center justify-center rounded-chip text-text-3 hover:bg-surface-2',
          focusRing,
        )}
      >
        <GripVertical aria-hidden className="size-5" />
      </button>
      <Summary lead={lead} onOpen={onOpen} />
    </li>
  );
};

/** A lead on the board: the house, who and how, and a handle to move it when the role may. */
export const LeadCard = (props: CardProps) =>
  useCan('handleInbox') ? (
    <MovableCard {...props} />
  ) : (
    <li className={CARD}>
      <Summary {...props} />
    </li>
  );
