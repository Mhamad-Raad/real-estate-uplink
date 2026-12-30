export const CODE = 'UPL-0001';
const EDITOR_TABS = ['prices', 'location', 'photos', 'tour', 'translations', 'history'];

/** The pages in the sidebar. */
export const SECTIONS = [
  '/overview',
  '/houses',
  '/tours',
  '/submissions',
  '/leads',
  '/home-sections',
  '/areas',
  '/team',
  '/activity',
  '/settings',
];

/** Every page of the dashboard that answers with 200. */
export const PAGES = [
  '/login',
  '/login/code',
  '/login/two-factor',
  '/login/forgot',
  '/login/password',
  ...SECTIONS,
  '/houses/new',
  `/houses/${CODE}`,
  ...EDITOR_TABS.map((tab) => `/houses/${CODE}/${tab}`),
  `/tours/${CODE}`,
];
