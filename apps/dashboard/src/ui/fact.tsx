import type { ReactNode } from 'react';

/** One fact about a record, inside a `dl`: what it is, and its value. */
export const Fact = ({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-caption text-text-3">{label}</dt>
    <dd className="text-body">{children}</dd>
  </div>
);
