const { withAndroidManifest } = require('@expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'com.wireguard.android.permission.CONTROL_TUNNELS',
  'android.permission.ACCESS_NETWORK_STATE',
];

const WIREGUARD_PACKAGE = 'com.wireguard.android';

module.exports = function withWireGuardControl(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults?.manifest;
    if (!manifest) return modConfig;

    if (!Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = [];
    }

    const existingPerms = new Set(
      manifest['uses-permission']
        .map((entry) => entry?.$?.['android:name'])
        .filter(Boolean)
    );

    for (const perm of REQUIRED_PERMISSIONS) {
      if (!existingPerms.has(perm)) {
        manifest['uses-permission'].push({
          $: { 'android:name': perm },
        });
      }
    }

    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [{}];
    } else if (!manifest.queries[0]) {
      manifest.queries[0] = {};
    }

    if (!Array.isArray(manifest.queries[0].package)) {
      manifest.queries[0].package = [];
    }

    const hasWireGuardQuery = manifest.queries[0].package.some(
      (entry) => entry?.$?.['android:name'] === WIREGUARD_PACKAGE
    );

    if (!hasWireGuardQuery) {
      manifest.queries[0].package.push({
        $: { 'android:name': WIREGUARD_PACKAGE },
      });
    }

    return modConfig;
  });
};
