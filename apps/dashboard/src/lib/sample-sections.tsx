'use client';

import { createContext, type ReactNode, use } from 'react';

/** A section of the dashboard, as the first part of its address. */
export type SampleSection =
  'overview' | 'tours' | 'submissions' | 'leads' | 'home-sections' | 'team' | 'activity';

const SampleSectionsContext = createContext<readonly SampleSection[]>([]);

export const SampleSectionsProvider = ({
  sections,
  children,
}: {
  readonly sections: readonly SampleSection[];
  readonly children: ReactNode;
}) => <SampleSectionsContext value={sections}>{children}</SampleSectionsContext>;

/**
 * Whether this section still shows made-up data while the rest of the dashboard is on the real API.
 * False when everything is sample data. Steps that only make sense on real data are off there.
 */
export const useIsSampleSection = (section: string) =>
  use(SampleSectionsContext).some((sample) => sample === section);
