import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  type ConfigPlugin,
} from 'expo/config-plugins';

const FILE = 'local_cleartext';

const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">localhost</domain>
    <domain includeSubdomains="false">127.0.0.1</domain>
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
`;

/**
 * Lets team builds load plain http from this computer only (the tour spike's test panoramas).
 * Everything else stays https-only. Store builds never use this plugin.
 */
export const withLocalCleartext: ConfigPlugin = (config) => {
  const withFile = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const folder = join(modConfig.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, `${FILE}.xml`), XML);
      return modConfig;
    },
  ]);
  return withAndroidManifest(withFile, (modConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    application.$['android:networkSecurityConfig'] = `@xml/${FILE}`;
    return modConfig;
  });
};
