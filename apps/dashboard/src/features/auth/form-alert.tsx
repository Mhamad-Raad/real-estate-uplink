'use client';

import { CircleAlert } from 'lucide-react';

/** The one message about the whole form, read out as soon as it appears. */
export const FormAlert = ({ message }: { readonly message: string | undefined }) => (
  <div role="alert">
    {message !== undefined && (
      <p className="flex items-start gap-2 rounded-input bg-danger/12 px-4 py-3 text-body text-danger">
        <CircleAlert aria-hidden className="mt-1 size-4 shrink-0" />
        {message}
      </p>
    )}
  </div>
);
