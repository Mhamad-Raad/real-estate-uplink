import { useRouter } from 'expo-router';
import { leave } from '@/lib/leave';
import { useScreenNavigation } from '@/lib/use-on-leave';

/**
 * Closes the tour to the page under it. With only Home under it, as for a link that started the app, it
 * closes to its house. A link opened while the app runs puts the tour on top of whatever is open, and
 * Close goes back to that. Without a house (a broken code) a tour over Home closes to Home.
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
