import { proxyToApi } from '@/lib/api-route';

// The staff API, served same-origin and passed on to the API (src/lib/api-proxy.ts).
export const GET = proxyToApi;
export const POST = proxyToApi;
export const PUT = proxyToApi;
export const PATCH = proxyToApi;
export const DELETE = proxyToApi;
