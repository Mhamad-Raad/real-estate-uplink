'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/ui';

const SectionError = ({
  error,
  retry,
}: {
  readonly error: unknown;
  readonly retry: () => void;
}) => {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return <ErrorState onRetry={retry} />;
};

export default SectionError;
