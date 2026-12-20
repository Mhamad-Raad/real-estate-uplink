import { Skeleton } from '@/ui';

const Loading = () => (
  <div className="flex flex-col gap-6" aria-busy>
    <Skeleton className="h-10 w-56" />
    <Skeleton className="h-64 w-full rounded-card" />
  </div>
);

export default Loading;
