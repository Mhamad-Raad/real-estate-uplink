import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { focusRing } from './button-styles';
import { cn } from './cn';

/**
 * Dense and calm (DESIGN.md): 14 px text, 40 px rows, a header that stays in view. Scrolls inside its
 * own box, so the header sticks and narrow screens scroll sideways instead of squeezing the columns.
 */
export const Table = ({
  label,
  className,
  ...props
}: HTMLAttributes<HTMLTableElement> & { readonly label: string }) => (
  // A keyboard must reach the scrolling area, and a screen reader must hear what it holds.
  <div
    role="region"
    aria-label={label}
    tabIndex={0}
    className={cn(
      'max-h-[calc(100dvh-12rem)] w-full overflow-auto rounded-card border border-line bg-surface',
      focusRing,
    )}
  >
    <table
      className={cn('w-full border-collapse text-[0.875rem] leading-5', className)}
      {...props}
    />
  </div>
);

export const TableHead = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('text-caption text-text-3', className)} {...props} />
);

export const TableBody = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody
    className={cn('[&>tr:not(:last-child)]:border-b [&>tr]:border-line', className)}
    {...props}
  />
);

export const TableRow = ({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('h-10 transition-colors hover:bg-surface-2/60', className)} {...props} />
);

export const TableHeader = ({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    scope="col"
    className={cn(
      'sticky top-0 z-10 border-b border-line bg-surface px-4 py-2 text-start font-medium whitespace-nowrap',
      className,
    )}
    {...props}
  />
);

export const TableCell = ({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('px-4 py-2 align-middle', className)} {...props} />
);
