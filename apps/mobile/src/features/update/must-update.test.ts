import { mustUpdate } from './must-update';

const config = { minSupportedVersion: { ios: '1.2.0', android: '1.10.0' } };

it('asks a build below the minimum to update', () => {
  expect(mustUpdate(config, 'ios', '1.1.9')).toBe(true);
  expect(mustUpdate(config, 'android', '1.9.3')).toBe(true);
});

it('lets the minimum and newer builds in', () => {
  expect(mustUpdate(config, 'ios', '1.2.0')).toBe(false);
  expect(mustUpdate(config, 'android', '1.10.0')).toBe(false);
  expect(mustUpdate(config, 'android', '2.0.0')).toBe(false);
});

it('lets the app open while the config is not known', () => {
  expect(mustUpdate(undefined, 'ios', '0.0.1')).toBe(false);
});

it('lets the app open when the build does not know its version', () => {
  expect(mustUpdate(config, 'ios', undefined)).toBe(false);
});
