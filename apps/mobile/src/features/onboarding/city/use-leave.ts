import { useRouter } from 'expo-router';
import { leave } from '@/lib/leave';

/** Back to where the city was opened from, or Home when a link opened it with nothing behind. */
export const useLeave = () => {
  const router = useRouter();
  return () => {
    leave(router, '/');
  };
};
