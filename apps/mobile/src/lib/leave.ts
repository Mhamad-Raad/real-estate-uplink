import type { Href, useRouter } from 'expo-router';

/** Back to the screen before, or to `fallback` when a link opened this one with nothing behind it. */
export const leave = (router: ReturnType<typeof useRouter>, fallback: Href) => {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
};
