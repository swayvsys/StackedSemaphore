const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const NETWORK_SECURITY_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

/**
 * Expo Config Plugin to configure custom Android Network Security:
 * 1. Creates network_security_config.xml permitting cleartext traffic and trusting user CA certs.
 * 2. Links the config in AndroidManifest.xml under <application> with usesCleartextTraffic="true".
 */
module.exports = function withCustomNetworkSecurity(config) {
  // 1. Write network_security_config.xml to res/xml/
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const resXmlDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      await fs.promises.mkdir(resXmlDir, { recursive: true });
      const filePath = path.join(resXmlDir, 'network_security_config.xml');
      await fs.promises.writeFile(filePath, NETWORK_SECURITY_CONFIG, 'utf8');
      return modConfig;
    },
  ]);

  // 2. Update AndroidManifest.xml
  config = withAndroidManifest(config, (modConfig) => {
    const mainApplication = modConfig.modResults?.manifest?.application?.[0];
    if (mainApplication && mainApplication.$) {
      mainApplication.$['android:networkSecurityConfig'] = '@xml/network_security_config';
      mainApplication.$['android:usesCleartextTraffic'] = 'true';
    }
    return modConfig;
  });

  return config;
};
