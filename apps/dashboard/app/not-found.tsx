import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, LogoGrid } from '@/ui';

const NotFound = async () => {
  const t = await getTranslate();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <LogoGrid size={56} />
      <h1 className="mt-2 text-title-1">{t('dashboard.notFound.title')}</h1>
      <p className="text-body text-text-3">{t('dashboard.notFound.body')}</p>
      <Link href="/houses" className={buttonStyles({ variant: 'secondary', className: 'mt-3' })}>
        {t('dashboard.notFound.home')}
      </Link>
    </main>
  );
};

export default NotFound;
