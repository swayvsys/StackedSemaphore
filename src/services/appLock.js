/**
 * Biometric / device-credential App Lock service (reused from StackedMemos).
 * Lazily requires `expo-local-authentication` so pure Node test scripts can import helpers safely.
 */

function getLocalAuth(override) {
  if (override) return override;
  try {
    return require('expo-local-authentication');
  } catch (_e) {
    return null;
  }
}

/**
 * Pure helper: determines whether the app should lock when returning from background.
 */
export function shouldLockOnResume({
  enabled,
  timeoutSeconds = 0,
  backgroundedAt = 0,
  now = Date.now(),
}) {
  if (!enabled) return false;
  if (!backgroundedAt || backgroundedAt <= 0) return false;
  const elapsedMs = Math.max(0, Number(now) - Number(backgroundedAt));
  const thresholdMs = Math.max(0, Number(timeoutSeconds || 0)) * 1000;
  return elapsedMs >= thresholdMs;
}

/**
 * Detects whether biometric hardware exists and has enrolled credentials.
 */
export async function getBiometricCapabilities({ localAuth } = {}) {
  const mod = getLocalAuth(localAuth);
  if (!mod || typeof mod.hasHardwareAsync !== 'function') {
    return { supported: false, enrolled: false };
  }
  try {
    const supported = Boolean(await mod.hasHardwareAsync());
    const enrolled =
      supported && typeof mod.isEnrolledAsync === 'function'
        ? Boolean(await mod.isEnrolledAsync())
        : false;
    return { supported, enrolled };
  } catch (_e) {
    return { supported: false, enrolled: false };
  }
}

/**
 * Prompts the user with native biometrics or device PIN/pattern fallback.
 */
export async function authenticateWithBiometrics({
  promptMessage = 'Unlock StackedSemaphore',
  cancelLabel = 'Cancel',
  fallbackLabel = 'Use device PIN',
  localAuth,
} = {}) {
  const mod = getLocalAuth(localAuth);
  if (!mod || typeof mod.authenticateAsync !== 'function') {
    return { success: false, error: 'UNAVAILABLE' };
  }
  try {
    const res = await mod.authenticateAsync({
      promptMessage,
      cancelLabel,
      fallbackLabel,
      disableDeviceFallback: false,
    });
    return {
      success: Boolean(res?.success),
      error: res?.error || null,
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'AUTH_ERROR',
    };
  }
}
