import { parseApiUrl, plainHttpHost } from './api-url';

const TEAM = { isTeamBuild: true };
const STORE = { isTeamBuild: false };

describe('parseApiUrl', () => {
  it.each([undefined, ''])('means the samples when it is %p', (value) => {
    expect(parseApiUrl(value, STORE)).toBeUndefined();
  });

  it('takes an https origin in every build', () => {
    expect(parseApiUrl('https://api.example.com', STORE)).toBe('https://api.example.com');
    expect(parseApiUrl('https://api.example.com:8443', TEAM)).toBe('https://api.example.com:8443');
  });

  it.each(['http://localhost:4100', 'http://10.0.2.2:4100', 'http://192.168.1.20:4100'])(
    'takes %s in a team build only',
    (value) => {
      expect(parseApiUrl(value, TEAM)).toBe(value);
      expect(() => parseApiUrl(value, STORE)).toThrow('must use https');
    },
  );

  it.each([
    'http://api.example.com',
    'https://api.example.com/',
    'https://api.example.com/v1',
    'https://api.example.com?a=1',
    'https://user:secret@api.example.com',
    'api.example.com',
    'ftp://api.example.com',
  ])('refuses %s', (value) => {
    expect(() => parseApiUrl(value, TEAM)).toThrow('must be an origin');
  });

  it('never repeats the value, which could hold a password', () => {
    expect(() => parseApiUrl('https://user:secret@api.example.com', TEAM)).toThrow(/^(?!.*secret)/);
  });
});

describe('plainHttpHost', () => {
  it('names the host of a local API, and none for https or no API', () => {
    expect(plainHttpHost('http://192.168.1.20:4100')).toBe('192.168.1.20');
    expect(plainHttpHost('https://api.example.com')).toBeUndefined();
    expect(plainHttpHost(undefined)).toBeUndefined();
  });
});
