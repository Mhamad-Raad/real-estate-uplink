'use client';

import { directionOf, formatDate, formatNumber, type Locale } from '@uplink/i18n';
import { type KeyboardEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/ui';
import { ChartColumn } from './chart-column';
import { type DayCount, dayToDate, isAllZero, valueScale } from './overview-numbers';
import { useUiLocale } from '@/lib/use-ui-locale';

export type Series = 'leads' | 'views';

const PLOT_HEIGHT = 'h-40';

/** The day an arrow key moves to, in reading order; undefined for any other key or past an end. */
export const nextDay = (key: string, index: number, count: number, locale: Locale) => {
  const forward = directionOf(locale) === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const backward = forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
  const targets: Record<string, number> = {
    [forward]: index + 1,
    [backward]: index - 1,
    Home: 0,
    End: count - 1,
  };
  const next = targets[key];
  return next === undefined || next < 0 || next >= count ? undefined : next;
};

/** Tooltips of the outer columns open toward the middle. */
const EDGE_COLUMNS = 4;
const alignOf = (index: number, count: number) =>
  index < EDGE_COLUMNS ? 'start' : index >= count - EDGE_COLUMNS ? 'end' : 'center';

const at = (value: number, top: number) => ({ bottom: `${String((value / top) * 100)}%` });

/** The first and the last day under the columns. */
const DayAxis = ({
  days,
  locale,
}: {
  readonly days: readonly DayCount[];
  readonly locale: Locale;
}) => {
  const [first, last] = [days[0], days.at(-1)];
  if (!first || !last) return null;
  return (
    <div aria-hidden className="flex justify-between text-caption text-text-3">
      <span>{formatDate(dayToDate(first.day), locale)}</span>
      <span>{formatDate(dayToDate(last.day), locale)}</span>
    </div>
  );
};

/** Columns per day, oldest at the reading start. Arrow keys move between days, as one tab stop. */
export const DailyChart = ({
  series,
  days,
}: {
  readonly series: Series;
  readonly days: readonly DayCount[];
}) => {
  const { t } = useTranslation();
  const locale = useUiLocale();
  const [active, setActive] = useState<number>();
  const [focusable, setFocusable] = useState(days.length - 1);
  const { top, ticks } = valueScale(Math.max(0, ...days.map(({ count }) => count)));
  const describe = ({ day, count }: DayCount) =>
    `${formatDate(dayToDate(day), locale)}: ${t(`dashboardOverview.chart.${series}Count`, {
      count,
      value: formatNumber(count),
    })}`;

  if (isAllZero(days)) {
    const empty = series === 'leads' ? 'emptyLeads' : 'emptyViews';
    return (
      <p className="py-12 text-center text-body text-text-3">
        {t(`dashboardOverview.chart.${empty}`)}
      </p>
    );
  }

  const move = (event: KeyboardEvent<HTMLDivElement>, index: number) => {
    const next = nextDay(event.key, index, days.length, locale);
    if (next === undefined) return;
    event.preventDefault();
    setFocusable(next);
    const sibling = event.currentTarget.parentElement?.children[next];
    if (sibling instanceof HTMLElement) sibling.focus();
  };

  return (
    <div className="flex gap-3">
      <div
        aria-hidden
        className={cn('relative w-14 shrink-0 text-caption text-text-3', PLOT_HEIGHT)}
      >
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute end-0 translate-y-1/2 tabular-nums"
            style={at(tick, top)}
          >
            {formatNumber(tick)}
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className={cn('relative', PLOT_HEIGHT)}>
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 h-px bg-line"
              style={at(tick, top)}
            />
          ))}
          <div
            role="group"
            aria-label={t(`dashboardOverview.chart.${series}`)}
            className="absolute inset-0 flex items-end"
            onPointerLeave={() => {
              setActive(undefined);
            }}
          >
            {days.map((entry, index) => (
              <ChartColumn
                key={entry.day}
                share={entry.count / top}
                description={describe(entry)}
                label={index === days.length - 1 ? formatNumber(entry.count) : undefined}
                isActive={active === index}
                isFocusable={focusable === index}
                tooltipAlign={alignOf(index, days.length)}
                onActivate={() => {
                  setActive(index);
                  setFocusable(index);
                }}
                onDeactivate={() => {
                  setActive(undefined);
                }}
                onKeyDown={(event) => {
                  move(event, index);
                }}
              />
            ))}
          </div>
        </div>
        <DayAxis days={days} locale={locale} />
      </div>
    </div>
  );
};
