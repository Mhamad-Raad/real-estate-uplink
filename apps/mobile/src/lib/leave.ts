import type { Href, useRouter } from 'expo-router';

/**
 * Back to the screen before, which is Home for a link that started the app (the anchor in
 * `app/_layout.tsx`). `fallback` is for a screen with nothing behind it.
 */
export const leave = (router: ReturnType<typeof useRouter>, fallback: Href) => {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
};
