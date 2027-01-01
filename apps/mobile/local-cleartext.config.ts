import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  type ConfigPlugin,
} from 'expo/config-plugins';

const FILE = 'local_cleartext';
const ATTRIBUTE = 'android:networkSecurityConfig';
const REFERENCE = `@xml/${FILE}`;
const RESOURCE = `res/xml/${FILE}.xml`;
// Debug resources override main ones of the same name, so debug builds get their own file. The
// debugOptimized build type copies debug's settings but not its source folder, so it needs one too.
const MAIN_FILE = `app/src/main/${RESOURCE}`;
const DEBUG_FILES = ['debug', 'debugOptimized'].map((type) => `app/src/${type}/${RESOURCE}`);

const HEADER = '<?xml version="1.0" encoding="utf-8"?>';

const THIS_COMPUTER = ['localhost', '127.0.0.1', '10.0.2.2'];

const onlyFor = (hosts: ReadonlySet<string>) => `${HEADER}
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
${[...hosts].map((host) => `    <domain includeSubdomains="false">${host}</domain>`).join('\n')}
  </domain-config>
</network-security-config>
`;

// A network security config wins over usesCleartextTraffic, which debug builds rely on to reach
// Metro over the network, so debug builds keep plain http open everywhere as before.
const DEBUG_ANYWHERE = `${HEADER}
<network-security-config>
  <base-config cleartextTrafficPermitted="true" />
</network-security-config>
`;

const writeResource = async (root: string, path: string, xml: string) => {
  const file = join(root, path);
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, xml);
};

/**
 * Lets team builds load plain http from this computer only (the tour spike's test panoramas), and
 * from `apiHost` when the build talks to an API on the local network. Everything else stays
 * https-only.
 */
export const withLocalCleartext: ConfigPlugin<{ readonly apiHost: string | undefined }> = (
  config,
  { apiHost },
) => {
  const hosts = new Set(apiHost === undefined ? THIS_COMPUTER : [...THIS_COMPUTER, apiHost]);
  const withFiles = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const root = modConfig.modRequest.platformProjectRoot;
      await writeResource(root, MAIN_FILE, onlyFor(hosts));
      await Promise.all(DEBUG_FILES.map((path) => writeResource(root, path, DEBUG_ANYWHERE)));
      return modConfig;
    },
  ]);
  return withAndroidManifest(withFiles, (modConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    application.$[ATTRIBUTE] = REFERENCE;
    return modConfig;
  });
};

/**
 * Store builds: takes out what a team build left in the native project, so a build made without
 * `prebuild --clean` cannot ship with plain http open.
 */
export const withoutLocalCleartext: ConfigPlugin = (config) => {
  const withoutFiles = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const root = modConfig.modRequest.platformProjectRoot;
      await Promise.all(
        [MAIN_FILE, ...DEBUG_FILES].map((path) => rm(join(root, path), { force: true })),
      );
      return modConfig;
    },
  ]);
  return withAndroidManifest(withoutFiles, (modConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    if (application.$[ATTRIBUTE] === REFERENCE) Reflect.deleteProperty(application.$, ATTRIBUTE);
    return modConfig;
  });
};
