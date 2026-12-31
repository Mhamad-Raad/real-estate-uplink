import { useRouter } from 'expo-router';
import { leave } from '@/lib/leave';
import { useScreenNavigation } from '@/lib/use-on-leave';

/**
 * Closes the tour to the page it was opened from. A link has only Home behind it, so there the tour
 * closes to its house. Without a house (a broken code) it closes to Home.
 */
export const useLeaveTour = (code: string | null) => {
  const router = useRouter();
  const navigation = useScreenNavigation();
  return () => {
    const { routes, index } = navigation.getState();
    const isOverHome = routes[index - 1]?.name === '(tabs)';
    if (code !== null && isOverHome) {
      router.replace({ pathname: '/house/[code]', params: { code } });
      return;
    }
    leave(router, '/');
  };
};
