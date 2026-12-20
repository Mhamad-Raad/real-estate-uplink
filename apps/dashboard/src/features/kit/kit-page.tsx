'use client';

import type { Locale } from '@uplink/i18n';
import { PageHeader } from '@/ui';
import { ContentSections } from './content-sections';
import { ControlSections } from './control-sections';

export const KitPage = ({ locale }: { readonly locale: Locale }) => (
  <>
    <PageHeader title="Kit" />
    <div className="flex flex-col gap-10">
      <ControlSections />
      <ContentSections locale={locale} />
    </div>
  </>
);
