import { useRouter } from 'expo-router';

/** Back to where the city was opened from, or Home when a link opened it with nothing behind. */
export const useLeave = () => {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
};
