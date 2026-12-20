import type { ReactNode } from 'react';

export const PageHeader = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children?: ReactNode;
}) => (
  <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
    <h1 className="text-title-1">{title}</h1>
    {children}
  </div>
);
