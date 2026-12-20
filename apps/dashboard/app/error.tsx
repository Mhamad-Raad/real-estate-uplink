'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/ui';

/** Catches what the section boundary cannot, such as a failure in the shell itself. */
const RootError = ({ error, retry }: { readonly error: unknown; readonly retry: () => void }) => {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <ErrorState onRetry={retry} />
    </main>
  );
};

export default RootError;
