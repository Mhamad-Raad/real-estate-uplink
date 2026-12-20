import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from './cn';

const badgeStyles = cva('inline-flex min-h-7 items-center gap-1.5 rounded-pill px-3 text-caption', {
  variants: {
    tone: {
      neutral: 'bg-surface-2 text-text-2',
      accent: 'bg-accent/15 text-accent',
      success: 'bg-success-soft text-success',
      warning: 'bg-warning/12 text-warning',
      danger: 'bg-danger/12 text-danger',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export const Badge = ({
  tone,
  className,
  children,
}: VariantProps<typeof badgeStyles> & {
  readonly className?: string;
  readonly children: ReactNode;
}) => <span className={cn(badgeStyles({ tone }), className)}>{children}</span>;
