import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { focusRing } from './button';
import { cn } from './cn';

/** Scrolls sideways on small screens instead of squeezing the columns. */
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
    className={cn('w-full overflow-x-auto rounded-card border border-line bg-surface', focusRing)}
  >
    <table className={cn('w-full border-collapse text-body', className)} {...props} />
  </div>
);

export const TableHead = (props: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className="border-b border-line text-caption text-text-3" {...props} />
);

export const TableBody = (props: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className="[&>tr:not(:last-child)]:border-b [&>tr]:border-line" {...props} />
);

export const TableRow = ({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('transition-colors hover:bg-surface-2/60', className)} {...props} />
);

export const TableHeader = ({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    scope="col"
    className={cn('px-4 py-3 text-start font-medium whitespace-nowrap', className)}
    {...props}
  />
);

export const TableCell = ({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('px-4 py-3 align-middle', className)} {...props} />
);
