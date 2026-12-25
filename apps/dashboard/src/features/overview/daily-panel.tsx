'use client';

import type { Overview } from '@uplink/contracts';
import { formatDate, formatNumber } from '@uplink/i18n';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  cn,
  focusRing,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/ui';
import { DailyChart, type Series } from './daily-chart';
import { dayToDate } from './overview-numbers';
import { useUiLocale } from '@/lib/use-ui-locale';

const SERIES: readonly Series[] = ['leads', 'views'];

const daysOf = (overview: Overview, series: Series) =>
  series === 'leads' ? overview.leadsPerDay : overview.viewsPerDay;

/** The last 14 days of leads or views, as a chart or, for anyone who prefers it, as a table. */
export const DailyPanel = ({ overview }: { readonly overview: Overview | undefined }) => {
  const { t } = useTranslation();
  const locale = useUiLocale();
  const headingId = useId();
  const [series, setSeries] = useState<Series>('leads');
  const [isTable, setIsTable] = useState(false);
  const days = overview && daysOf(overview, series);
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-5 rounded-card border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="text-title-3">
          {t('dashboardOverview.chart.title')}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t('dashboardOverview.chart.series')}
            className="flex gap-1 rounded-pill bg-surface-2 p-1"
          >
            {SERIES.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={series === option}
                onClick={() => {
                  setSeries(option);
                }}
                className={cn(
                  'min-h-11 rounded-pill px-4 text-body-strong text-text-2 lg:min-h-9',
                  'aria-pressed:bg-accent aria-pressed:text-on-accent',
                  focusRing,
                )}
              >
                {t(`dashboardOverview.chart.${option}`)}
              </button>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsTable((current) => !current);
            }}
          >
            {t(isTable ? 'dashboardOverview.chart.showChart' : 'dashboardOverview.chart.showTable')}
          </Button>
        </div>
      </div>
      {days === undefined ? (
        <Skeleton className="h-48 w-full" />
      ) : isTable ? (
        <Table label={t(`dashboardOverview.chart.${series}`)}>
          <TableHead>
            <TableRow>
              <TableHeader>{t('dashboardOverview.chart.day')}</TableHeader>
              <TableHeader className="text-end">{t('dashboardOverview.chart.count')}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {days.map(({ day, count }) => (
              <TableRow key={day}>
                <TableCell>{formatDate(dayToDate(day), locale)}</TableCell>
                <TableCell className="text-end tabular-nums">{formatNumber(count)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <DailyChart series={series} days={days} />
      )}
    </section>
  );
};
