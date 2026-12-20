'use client';

import type { VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from './cn';
import { LogoGrid } from './logo-grid';
import { buttonStyles } from './button-styles';

export { buttonStyles, focusRing } from './button-styles';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonStyles> & { readonly isLoading?: boolean };

export const Button = ({
  variant,
  size,
  isLoading = false,
  className,
  children,
  disabled,
  onClick,
  type = 'button',
  ...props
}: ButtonProps) => {
  const { t } = useTranslation();
  return (
    <button
      type={type}
      className={cn(buttonStyles({ variant, size }), isLoading && 'cursor-progress', className)}
      disabled={disabled}
      // Not the native disabled: that would throw keyboard focus out of the button while it works.
      aria-disabled={isLoading || undefined}
      onClick={
        isLoading
          ? (event) => {
              event.preventDefault();
            }
          : onClick
      }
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
      <span role="status" className="sr-only">
        {isLoading ? t('states.loading') : ''}
      </span>
    </button>
  );
};
