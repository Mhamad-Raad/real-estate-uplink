'use client';

import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useIsSampleSection } from '@/lib/sample-sections';

/** On the real API, says which pages still show made-up data, so nobody takes it for ours. */
export const SampleNote = () => {
  const { t } = useTranslation();
  const section = usePathname().split('/')[1] ?? '';
  const isSample = useIsSampleSection(section);
  if (!isSample) return null;
  return (
    <p
      role="note"
      className="mb-6 rounded-input border border-warning bg-surface-2 p-3 text-body text-text"
    >
      {/* The tours page lists the houses, which are real. */}
      {t(section === 'tours' ? 'dashboard.sampleToursNote' : 'dashboard.sampleNote')}
    </p>
  );
};
