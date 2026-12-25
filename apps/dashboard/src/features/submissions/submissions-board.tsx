'use client';

import { useStaffSubmissions } from '@uplink/api-client';
import {
  type StaffSubmission,
  type SubmissionStatus,
  submissionStatusSchema,
} from '@uplink/contracts';
import { formatDate, formatMoney, formatPhone, isolateLtr } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAreaNames, useMembers } from '@/lib/directory';
import { useLocale } from '@/lib/use-locale';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  LoadingRows,
  Select,
  Sheet,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  focusRing,
  cn,
} from '@/ui';
import { STATUS_TONE } from './submission-status';
import { SubmissionDetail } from './submission-detail';

const ALL = 'all';
type Filter = SubmissionStatus | typeof ALL;

const StatusFilter = ({
  value,
  onChange,
}: {
  readonly value: Filter;
  readonly onChange: (value: Filter) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="w-60">
      <Field label={t('dashboardSubmissions.statusFilter')}>
        {(control) => (
          <Select<Filter>
            {...control}
            placeholder={t('dashboardSubmissions.allStatuses')}
            value={value}
            options={[
              { value: ALL, label: t('dashboardSubmissions.allStatuses') },
              ...submissionStatusSchema.options.map((status) => ({
                value: status,
                label: t(`dashboardSubmissions.statuses.${status}`),
              })),
            ]}
            onValueChange={onChange}
          />
        )}
      </Field>
    </div>
  );
};

const Row = ({
  submission,
  onOpen,
}: {
  readonly submission: StaffSubmission;
  readonly onOpen: () => void;
}) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const areaName = useAreaNames();
  const { nameOf } = useMembers();
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('dashboardSubmissions.open', {
            reference: isolateLtr(submission.reference),
          })}
          className={cn(
            'min-h-11 rounded-chip font-mono text-accent underline-offset-4 hover:underline',
            focusRing,
          )}
        >
          {isolateLtr(submission.reference)}
        </button>
      </TableCell>
      <TableCell dir="auto">{submission.ownerName}</TableCell>
      <TableCell className="whitespace-nowrap">{formatPhone(submission.ownerPhone)}</TableCell>
      <TableCell>{areaName(submission.areaId)}</TableCell>
      <TableCell>{t(`types.${submission.propertyType}`)}</TableCell>
      <TableCell>{t(submission.deal === 'sale' ? 'deal.buy' : 'deal.rent')}</TableCell>
      <TableCell className="text-end whitespace-nowrap">
        {formatMoney(submission.askingPrice, locale)}
      </TableCell>
      <TableCell>
        <Badge tone={STATUS_TONE[submission.status]}>
          {t(`dashboardSubmissions.statuses.${submission.status}`)}
        </Badge>
      </TableCell>
      <TableCell dir="auto">
        {nameOf(submission.assignedTo) ?? t('dashboardSubmissions.nobody')}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {formatDate(new Date(submission.createdAt), locale)}
      </TableCell>
    </TableRow>
  );
};

const HEADERS = [
  'reference',
  'owner',
  'phone',
  'area',
  'type',
  'deal',
  'askingPrice',
  'status',
  'assignee',
  'received',
] as const;

/** Submitted houses: a table to scan, and a panel to work one through its steps. */
export const SubmissionsBoard = () => {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>(ALL);
  const [open, setOpen] = useState<Pick<StaffSubmission, 'id' | 'reference'>>();
  const submissions = useStaffSubmissions(filter === ALL ? {} : { status: filter });
  const rows = submissions.data?.pages.flatMap(({ items }) => items) ?? [];
  const body = () => {
    if (submissions.isPending) return <LoadingRows />;
    if (submissions.isError) return <ErrorState onRetry={() => void submissions.refetch()} />;
    if (rows.length === 0) {
      return filter === ALL ? (
        <EmptyState
          title={t('dashboardSubmissions.emptyTitle')}
          body={t('dashboardSubmissions.emptyBody')}
        />
      ) : (
        <EmptyState
          title={t('dashboardSubmissions.noMatchTitle')}
          body={t('dashboardSubmissions.noMatchBody')}
        />
      );
    }
    return (
      <Table label={t('dashboardSubmissions.table')}>
        <TableHead>
          <tr>
            {HEADERS.map((key) => (
              <TableHeader key={key} className={key === 'askingPrice' ? 'text-end' : undefined}>
                {t(`dashboardSubmissions.${key}`)}
              </TableHeader>
            ))}
          </tr>
        </TableHead>
        <TableBody>
          {rows.map((submission) => (
            <Row
              key={submission.id}
              submission={submission}
              onOpen={() => {
                setOpen(submission);
              }}
            />
          ))}
        </TableBody>
      </Table>
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <StatusFilter value={filter} onChange={setFilter} />
      {body()}
      {submissions.hasNextPage && (
        <Button
          variant="secondary"
          className="self-center"
          isLoading={submissions.isFetchingNextPage}
          onClick={() => void submissions.fetchNextPage()}
        >
          {t('dashboardSubmissions.more')}
        </Button>
      )}
      <Sheet
        open={open !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOpen(undefined);
        }}
        title={
          open
            ? t('dashboardSubmissions.detailTitle', { reference: isolateLtr(open.reference) })
            : ''
        }
      >
        {open && <SubmissionDetail id={open.id} />}
      </Sheet>
    </div>
  );
};
