import type { Route } from 'next';

/** The house editor's tabs, in order. Details is the editor's own address; the others add a part. */
export const EDITOR_TABS = [
  'details',
  'prices',
  'location',
  'photos',
  'tour',
  'translations',
  'history',
] as const;

export type EditorTab = (typeof EDITOR_TABS)[number];

// Typed routes check only literal links; a built one needs the cast (Next.js typedRoutes docs).
export const houseHref = (code: string) => `/houses/${encodeURIComponent(code)}` as Route;

export const editorTabHref = (code: string, tab: EditorTab) =>
  tab === 'details' ? houseHref(code) : (`/houses/${encodeURIComponent(code)}/${tab}` as Route);
