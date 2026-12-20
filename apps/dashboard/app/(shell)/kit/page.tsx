import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KitPage } from '@/features/kit';
import { isKitEnabled } from '@/lib/kit-enabled';
import { readPreferences } from '@/lib/read-preferences';

export const metadata: Metadata = { title: 'Kit', robots: { index: false, follow: false } };

const Page = async () => {
  if (!isKitEnabled) notFound();
  const { locale } = await readPreferences();
  return <KitPage locale={locale} />;
};

export default Page;
