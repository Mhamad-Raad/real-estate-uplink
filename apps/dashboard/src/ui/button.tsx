import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';
import { LogoGrid } from './logo-grid';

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
      size: { md: 'min-h-11 px-5', sm: 'min-h-9 px-4 text-caption', icon: 'size-11' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonStyles> & { readonly isLoading?: boolean };

export const Button = ({
  variant,
  size,
  isLoading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) => (
  <button
    type={type}
    className={cn(buttonStyles({ variant, size }), className)}
    disabled={disabled === true || isLoading}
    aria-busy={isLoading || undefined}
    {...props}
  >
    {/* Hidden by opacity, not visibility, so screen readers still hear the name. */}
    <span className={cn('inline-flex items-center gap-2', isLoading && 'opacity-0')}>
      {children}
    </span>
    {isLoading && (
      <span className="absolute inset-0 flex items-center justify-center">
        <LogoGrid size={18} isBlinking />
      </span>
    )}
  </button>
);
