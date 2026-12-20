'use client';

import { ErrorState } from '@/ui';

const Error = ({ reset }: { readonly error: Error; readonly reset: () => void }) => (
  <ErrorState onRetry={reset} />
);

export default Error;
