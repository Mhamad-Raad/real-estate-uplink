import { cn } from './cn';

export const Skeleton = ({ className }: { readonly className?: string }) => (
  <span
    aria-hidden
    className={cn(
      'block animate-pulse rounded-input bg-surface-2 motion-reduce:animate-none',
      className,
    )}
  />
);
