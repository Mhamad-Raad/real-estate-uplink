import type { ReactNode } from 'react';
import { cn } from '@/ui';

/** A titled group of fields on a solid surface (DESIGN §4: forms never sit on glass). */
export const FormSection = ({
  title,
  hint,
  isWide = false,
  children,
}: {
  readonly title: string;
  readonly hint?: string;
  /** One column for content that lays itself out, such as a list of checkboxes. */
  readonly isWide?: boolean;
  readonly children: ReactNode;
}) => (
  <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
    <div className="flex flex-col gap-1">
      <h2 className="text-title-3">{title}</h2>
      {hint !== undefined && <p className="text-caption text-text-3">{hint}</p>}
    </div>
    <div className={cn('grid gap-4', !isWide && 'sm:grid-cols-2 lg:grid-cols-3')}>{children}</div>
  </section>
);
