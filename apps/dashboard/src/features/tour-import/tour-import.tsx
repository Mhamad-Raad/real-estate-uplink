'use client';

import dynamic from 'next/dynamic';
import { useCan } from '@/lib/staff-role';
import { Skeleton } from '@/ui';
import type { ImportPanelProps } from './import-panel';

const ImportPanel = dynamic(() => import('./import-panel').then((module) => module.ImportPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-20 w-full rounded-card" />,
});

/** The tour's folder import, for those who build tours. Its code loads only where it is shown. */
export const TourImport = (props: ImportPanelProps) =>
  useCan('buildTours') ? <ImportPanel {...props} /> : null;
