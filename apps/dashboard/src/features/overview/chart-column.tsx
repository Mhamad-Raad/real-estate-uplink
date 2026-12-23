'use client';

import type { KeyboardEvent } from 'react';
import { cn, focusRing } from '@/ui';

/*
 * One series, so one colour and no legend (dataviz). The accent is mixed a little toward the deep
 * purple: in dark mode the plain accent is too light for a mark (OKLCH L above 0.70); in light mode
 * both tokens are the same purple, so nothing changes.
 */
const BAR = 'bg-[color-mix(in_oklab,var(--color-accent)_80%,var(--color-purple))]';

type ChartColumnProps = {
  /** Share of the axis top, 0 to 1. */
  readonly share: number;
  readonly description: string;
  /** Shown over the column when it is not active: the latest day carries its number. */
  readonly label: string | undefined;
  readonly isActive: boolean;
  readonly isFocusable: boolean;
  /** Columns near an edge open their tooltip inward, so it never leaves the chart. */
  readonly tooltipAlign: 'start' | 'center' | 'end';
  readonly onActivate: () => void;
  readonly onDeactivate: () => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

/** A day's column. The whole band is the hover and focus target, bigger than the bar. */
export const ChartColumn = ({
  share,
  description,
  label,
  isActive,
  isFocusable,
  tooltipAlign,
  onActivate,
  onDeactivate,
  onKeyDown,
}: ChartColumnProps) => {
  const height = `${String(share * 100)}%`;
  return (
    <div
      role="img"
      aria-label={description}
      tabIndex={isFocusable ? 0 : -1}
      onPointerEnter={onActivate}
      onFocus={onActivate}
      onBlur={onDeactivate}
      onKeyDown={onKeyDown}
      className={cn('relative flex h-full flex-1 items-end justify-center', focusRing)}
    >
      <span
        className={cn('block w-[60%] max-w-6 rounded-t-[4px]', BAR, isActive && 'opacity-80')}
        style={{ height }}
      />
      {label !== undefined && !isActive && (
        <span
          aria-hidden
          className="absolute text-caption text-text-2 tabular-nums"
          style={{ bottom: `calc(${height} + 4px)` }}
        >
          {label}
        </span>
      )}
      {isActive && (
        // The label already says it; the tooltip only shows it to sighted readers.
        <span
          aria-hidden
          data-testid="chart-tooltip"
          className={cn(
            'pointer-events-none absolute z-10 w-max max-w-48 rounded-input border border-line',
            'bg-bg-raised px-3 py-2 text-caption text-text shadow-featured',
            tooltipAlign === 'start' && 'start-0',
            tooltipAlign === 'end' && 'end-0',
          )}
          style={{ bottom: `calc(${height} + 8px)` }}
        >
          {description}
        </span>
      )}
    </div>
  );
};
