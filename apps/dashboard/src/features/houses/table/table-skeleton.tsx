import { Skeleton, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui';

const ROWS = 8;
/** One width per column, in the order of `houseColumns`. */
const COLUMNS = [
  'size-10',
  'w-20',
  'w-48',
  'w-32',
  'w-16',
  'w-20',
  'w-24',
  'w-20',
  'w-24',
  'size-8',
] as const;

/** The table's shape while the houses load. Screen readers hear "Loading" instead. */
export const TableSkeleton = ({ loading }: { readonly loading: string }) => (
  <div aria-busy>
    <span role="status" className="sr-only">
      {loading}
    </span>
    <div aria-hidden className="w-full overflow-hidden rounded-card border border-line bg-surface">
      <table className="w-full border-collapse">
        <TableHead>
          <tr>
            {COLUMNS.map((width, column) => (
              <TableHeader key={`${String(column)}-${width}`}>
                <Skeleton className="h-3 w-12" />
              </TableHeader>
            ))}
          </tr>
        </TableHead>
        <TableBody>
          {Array.from({ length: ROWS }, (_, row) => (
            <TableRow key={row}>
              {COLUMNS.map((width, column) => (
                <TableCell key={`${String(column)}-${width}`}>
                  <Skeleton className={`h-4 ${width}`} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  </div>
);
