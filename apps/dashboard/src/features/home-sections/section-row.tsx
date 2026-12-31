'use client';

import { useSortable } from '@dnd-kit/react/sortable';
import type { StaffHomeSection } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { ArrowDown, ArrowUp, GripVertical, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, cn, focusRing, Switch } from '@/ui';

export type SectionRowProps = {
  readonly section: StaffHomeSection;
  readonly title: string;
  readonly cityName: string;
  readonly index: number;
  readonly count: number;
  readonly canEdit: boolean;
  readonly isBusy: boolean;
  readonly onMove: (to: number) => void;
  readonly onToggle: (isActive: boolean) => void;
  readonly onEdit: () => void;
};

const MoveButtons = ({ title, index, count, isBusy, onMove }: SectionRowProps) => {
  const { t } = useTranslation();
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardHomeSections.moveUp', { title })}
        disabled={index === 0 || isBusy}
        onClick={() => {
          onMove(index - 1);
        }}
      >
        <ArrowUp aria-hidden className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardHomeSections.moveDown', { title })}
        disabled={index === count - 1 || isBusy}
        onClick={() => {
          onMove(index + 1);
        }}
      >
        <ArrowDown aria-hidden className="size-4" />
      </Button>
    </>
  );
};

/** One section: what it shows and where, whether it is shown, and ways to move and edit it. */
export const SectionRow = (props: SectionRowProps) => {
  const { t } = useTranslation();
  const { section, title, cityName, index, canEdit, isBusy, onToggle, onEdit } = props;
  const { ref, handleRef, isDragging } = useSortable({
    id: section.id,
    index,
    disabled: !canEdit || isBusy,
  });
  return (
    <li
      ref={ref}
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-input border border-line bg-surface p-2',
        isDragging && 'opacity-70',
        !section.isActive && 'border-dashed',
      )}
    >
      {canEdit && (
        <button
          ref={handleRef}
          type="button"
          aria-label={t('dashboardHomeSections.drag', { title })}
          className={cn(
            'flex size-11 shrink-0 cursor-grab items-center justify-center rounded-chip text-text-3 hover:bg-surface-2',
            focusRing,
          )}
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      )}
      {/* On a phone the text fills the first line beside the handle, and the controls go below. */}
      <div className="flex min-w-0 grow basis-[calc(100%-3.25rem)] flex-col gap-0.5 px-1 sm:basis-0">
        <span className="truncate text-body-strong" dir="auto">
          {title}
        </span>
        <span className="text-caption text-text-3">
          {t('dashboardHomeSections.summary', {
            type: t(`dashboardHomeSections.types.${section.type}`),
            layout: t(`dashboardHomeSections.layouts.${section.layout}`),
            city: cityName,
            most: formatNumber(section.maxItems),
          })}
        </span>
      </div>
      <Switch
        label={
          <>
            <span aria-hidden>{t('dashboardHomeSections.shown')}</span>
            <span className="sr-only">{t('dashboardHomeSections.showTitle', { title })}</span>
          </>
        }
        checked={section.isActive}
        disabled={!canEdit || isBusy}
        onCheckedChange={onToggle}
      />
      {canEdit && (
        <>
          <MoveButtons {...props} />
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('dashboardHomeSections.edit', { title })}
            onClick={onEdit}
          >
            <Pencil aria-hidden className="size-4" />
          </Button>
        </>
      )}
    </li>
  );
};
