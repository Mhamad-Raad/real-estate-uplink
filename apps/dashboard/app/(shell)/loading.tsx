import { getTranslate } from '@/lib/translate';
import { LogoGridLoader, Skeleton } from '@/ui';

const Loading = async () => {
  const t = await getTranslate();
  return (
    <div className="flex flex-col gap-6">
      <LogoGridLoader label={t('states.loading')} />
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
};

export default Loading;
