import { PermissionsAndroid, Platform } from 'react-native';
import WireGuardControl from '../../modules/wireguard-control';

export const WIREGUARD_CONTROL_PERMISSION =
  'com.wireguard.android.permission.CONTROL_TUNNELS';

export function isNativeWireGuardAvailable({
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
} = {}) {
  return platformOs === 'android' && Boolean(nativeModule);
}

export async function getWireGuardStatus({
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
} = {}) {
  if (!isNativeWireGuardAvailable({ nativeModule, platformOs })) {
    return {
      available: false,
      installed: false,
      vpnActive: false,
      hasPermission: false,
    };
  }

  try {
    const [installed, vpnActive, hasPermission] = await Promise.all([
      nativeModule.isWireGuardInstalled(),
      nativeModule.isVpnActive(),
      nativeModule.hasControlPermission(),
    ]);

    return {
      available: true,
      installed: Boolean(installed),
      vpnActive: Boolean(vpnActive),
      hasPermission: Boolean(hasPermission),
    };
  } catch (_err) {
    return {
      available: true,
      installed: false,
      vpnActive: false,
      hasPermission: false,
    };
  }
}

export async function requestWireGuardPermission({
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
  permissionsAndroid = PermissionsAndroid,
} = {}) {
  if (!isNativeWireGuardAvailable({ nativeModule, platformOs })) {
    return false;
  }

  try {
    if (await nativeModule.hasControlPermission()) {
      return true;
    }

    if (permissionsAndroid?.request) {
      await permissionsAndroid.request(WIREGUARD_CONTROL_PERMISSION, {
        title: 'WireGuard-Steuerung erlauben',
        message:
          'StackedSemaphore benötigt die Berechtigung, deinen WireGuard-Tunnel direkt ein- und auszuschalten.',
        buttonPositive: 'Erlauben',
        buttonNegative: 'Abbrechen',
      });
    }

    return Boolean(await nativeModule.hasControlPermission());
  } catch (_err) {
    return false;
  }
}

export async function toggleWireGuardTunnel({
  tunnelName,
  targetUp,
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
  permissionsAndroid = PermissionsAndroid,
} = {}) {
  if (!isNativeWireGuardAvailable({ nativeModule, platformOs })) {
    return { ok: false, reason: 'EXPO_GO_UNSUPPORTED' };
  }

  const cleanTunnel = String(tunnelName || '').trim();
  if (!cleanTunnel) {
    return { ok: false, reason: 'MISSING_TUNNEL_NAME' };
  }

  try {
    const installed = Boolean(await nativeModule.isWireGuardInstalled());
    if (!installed) {
      return { ok: false, reason: 'WIREGUARD_NOT_INSTALLED' };
    }

    let hasPermission = Boolean(await nativeModule.hasControlPermission());
    if (!hasPermission) {
      hasPermission = await requestWireGuardPermission({
        nativeModule,
        platformOs,
        permissionsAndroid,
      });
    }

    if (!hasPermission) {
      return { ok: false, reason: 'PERMISSION_REQUIRED' };
    }

    return await nativeModule.setTunnelState(cleanTunnel, Boolean(targetUp));
  } catch (err) {
    return {
      ok: false,
      reason: 'BROADCAST_FAILED',
      message: err?.message || '',
    };
  }
}

export async function openWireGuardApp({
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
} = {}) {
  if (!isNativeWireGuardAvailable({ nativeModule, platformOs })) {
    return false;
  }
  try {
    return Boolean(await nativeModule.openWireGuardApp());
  } catch (_err) {
    return false;
  }
}

export async function openOwnAppSettings({
  nativeModule = WireGuardControl,
  platformOs = Platform.OS,
} = {}) {
  if (!isNativeWireGuardAvailable({ nativeModule, platformOs })) {
    return false;
  }
  try {
    return Boolean(await nativeModule.openAppSettings());
  } catch (_err) {
    return false;
  }
}
