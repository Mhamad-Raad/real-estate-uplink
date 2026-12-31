import { loadPage } from './load-page';
import { leaveForSession, NOBODY } from './session-change';
import { currentPage, signInPath } from './sign-in-path';

/** The session ended while a page was open: start again at sign-in, which leads back here. */
export const leaveForSignIn = () => {
  if (window.location.pathname.startsWith('/login')) return;
  leaveForSession(NOBODY, 'ended', () => {
    loadPage(signInPath(currentPage()));
  });
};
