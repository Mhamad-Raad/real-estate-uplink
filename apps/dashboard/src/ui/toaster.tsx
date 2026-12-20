'use client';

import type { Scheme } from '@uplink/design-tokens';
import { Toaster as Sonner } from 'sonner';

export { toast } from 'sonner';

export const Toaster = ({
  theme,
  dir,
}: {
  readonly theme: Scheme;
  readonly dir: 'rtl' | 'ltr';
}) => (
  <Sonner
    theme={theme}
    dir={dir}
    position="bottom-center"
    toastOptions={{
      unstyled: true,
      classNames: {
        toast:
          'flex w-full items-center gap-3 rounded-input border border-(--glass-pill-border) bg-(--glass-pill-tint) p-4 text-body text-text backdrop-blur-(--glass-pill-blur)',
        success: '[&_[data-icon]]:text-success',
        error: '[&_[data-icon]]:text-danger',
      },
    }}
  />
);
