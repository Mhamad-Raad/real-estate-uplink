import { storage } from '@/lib/storage';
import { keepHouseLink, takeHouseLink } from './house-link';

const finishFirstLaunch = () => {
  storage.set('locale', 'ckb');
  storage.set('introSeen', true);
  storage.set('cityId', 'c1');
};

beforeEach(() => {
  storage.clearAll();
});

it.each([
  ['uplinkrealestate://house/UPL-0002', '/house/UPL-0002'],
  ['uplinkrealestate:///house/UPL-0002/', '/house/UPL-0002'],
  ['https://example.com/house/UPL-0002?from=chat', '/house/UPL-0002'],
  ['/house/UPL-0002/tour', '/house/UPL-0002/tour'],
])('keeps %s during the first launch and gives it once', (url, path) => {
  keepHouseLink(url);
  expect(takeHouseLink()).toBe(path);
  expect(takeHouseLink()).toBeNull();
});

it.each([
  'uplinkrealestate://',
  'uplinkrealestate://privacy',
  'uplinkrealestate://privacy?next=/house/UPL-0002',
  'uplinkrealestate://privacy#/house/UPL-0002',
  'uplinkrealestate://house/nonsense',
  'uplinkrealestate://house/UPL-0002/other',
  'uplinkrealestate://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081',
])('leaves %s alone', (url) => {
  keepHouseLink(url);
  expect(takeHouseLink()).toBeNull();
});

it('keeps nothing once the first launch is finished, as the link opens by itself', () => {
  finishFirstLaunch();
  keepHouseLink('uplinkrealestate://house/UPL-0002');
  expect(takeHouseLink()).toBeNull();
});
