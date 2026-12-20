import { cva } from 'class-variance-authority';

export const focusRing =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export const buttonStyles = cva(
  [
    'relative inline-flex items-center justify-center gap-2 rounded-pill text-body-strong',
    'transition-colors duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-60',
    focusRing,
  ],
  {
    variants: {
      variant: {
        primary: 'bg-accent text-on-accent hover:bg-accent/90',
        secondary: 'border border-line-strong bg-surface-2 text-text hover:bg-surface',
        ghost: 'text-accent hover:bg-surface-2',
        danger: 'bg-danger text-on-accent hover:bg-danger/90',
      },
      // Phones get 44 px targets; desktop pointers can use the smaller size.
      size: { md: 'min-h-11 px-5', sm: 'min-h-11 px-4 text-caption lg:min-h-9', icon: 'size-11' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);
