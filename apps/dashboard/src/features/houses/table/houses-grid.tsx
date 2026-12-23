'use client';

import type { ReactTable } from '@tanstack/react-table';
import type { StaffListing } from '@uplink/contracts';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn, focusRing, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui';
import { type houseTableFeatures, isSortable } from './table-features';

type HouseTable = ReactTable<typeof houseTableFeatures, StaffListing>;

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

const SortIcon = ({ direction }: { readonly direction: false | 'asc' | 'desc' }) => {
  const className = 'size-4 shrink-0';
  if (direction === 'asc') return <ArrowUp aria-hidden className={className} />;
  if (direction === 'desc') return <ArrowDown aria-hidden className={className} />;
  return <ArrowUpDown aria-hidden className={cn(className, 'text-text-4')} />;
};

/** The rows of one page. Sortable headers are buttons; the header says which way it is sorted. */
export const HousesGrid = ({
  table,
  label,
}: {
  readonly table: HouseTable;
  readonly label: string;
}) => {
  const { t } = useTranslation();
  return (
    <Table label={label}>
      <TableHead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => {
              const { column } = header;
              const { meta } = column.columnDef;
              const canSort = isSortable(column.id) && column.getCanSort();
              const direction = column.getIsSorted();
              return (
                <TableHeader
                  key={header.id}
                  className={cn(meta?.align === 'end' && 'text-end')}
                  {...(canSort && {
                    'aria-sort': direction === false ? 'none' : ARIA_SORT[direction],
                  })}
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={column.getToggleSortingHandler()}
                      aria-label={t('dashboardHousesTable.sortBy', {
                        column: meta?.label ?? column.id,
                      })}
                      className={cn(
                        'inline-flex min-h-11 items-center gap-1.5 rounded-chip px-1 -mx-1 hover:text-text',
                        meta?.align === 'end' && 'flex-row-reverse',
                        focusRing,
                      )}
                    >
                      <table.FlexRender header={header} />
                      <SortIcon direction={direction} />
                    </button>
                  ) : (
                    <table.FlexRender header={header} />
                  )}
                </TableHeader>
              );
            })}
          </tr>
        ))}
      </TableHead>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => (
              <TableCell
                key={cell.id}
                className={cn(cell.column.columnDef.meta?.align === 'end' && 'text-end')}
              >
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
