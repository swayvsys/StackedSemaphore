const { withAndroidManifest } = require('@expo/config-plugins');

const NOTIFICATION_PERMISSION = 'android.permission.POST_NOTIFICATIONS';

/**
 * Expo Config Plugin to declare POST_NOTIFICATIONS for tracker-free local task alerts.
 */
module.exports = function withTaskNotifier(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults?.manifest;
    if (!manifest) return modConfig;

    if (!Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = [];
    }

    const exists = manifest['uses-permission'].some(
      (entry) => entry?.$?.['android:name'] === NOTIFICATION_PERMISSION
    );

    if (!exists) {
      manifest['uses-permission'].push({
        $: { 'android:name': NOTIFICATION_PERMISSION },
      });
    }

    return modConfig;
  });
};
