import { type NextRequest, NextResponse } from 'next/server';
import { pagePolicy } from '@/lib/content-security-policy';
import { mediaSources } from '@/lib/media-config';

/**
 * Gives every page its content policy with a nonce of its own. Next.js reads the nonce from the
 * request's policy and puts it on its scripts and styles; the page's own code reads it from there
 * (`src/lib/page-nonce.ts`).
 */
export const proxy = (request: NextRequest) => {
  const policy = pagePolicy({
    nonce: crypto.randomUUID().replaceAll('-', ''),
    isDevelopment: process.env.NODE_ENV === 'development',
    ...mediaSources(),
  });
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
};

export const config = {
  // Everything but built files, resized images and the staff API, which are not pages. They get
  // their own policy in next.config.ts (images from Next.js). Prefetches are not left out: a
  // browser may show a page it asked for ahead of time.
  matcher: '/((?!_next/static/|_next/image$|v1/).*)',
};
