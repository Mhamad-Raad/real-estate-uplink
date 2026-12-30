import { expect, it } from 'vitest';
import { historyPosition, watchHistory } from './history-guard';

/** Where the tab stands now; jsdom has no Navigation API, so this is our own number. */
const position = () => {
  const now = historyPosition();
  if (now === undefined) throw new Error('This entry has no number.');
  return now;
};

it('counts an entry made by a link to a place on the page', () => {
  watchHistory();
  window.history.pushState(null, '', '/a');
  window.history.pushState(null, '', '/b');
  const before = position();
  window.location.hash = '#main';
  expect(historyPosition()).toBeUndefined();
  window.history.pushState(null, '', '/c');
  expect(position() - before).toBe(2);
});

it('keeps the count when the router rewrites such an entry', () => {
  const before = position();
  window.location.hash = '#main';
  window.history.replaceState({ router: 'state' }, '');
  expect(window.history.state).toMatchObject({ router: 'state' });
  expect(position() - before).toBe(1);
  window.history.pushState(null, '', '/d');
  expect(position() - before).toBe(2);
});
