import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Encrypted token storage wrapper backed by `expo-secure-store` (Android Keystore / iOS Keychain).
 * Falls back cleanly to AsyncStorage in environments without native SecureStore (e.g. Web / Node tests).
 */

function getSecureStoreModule(override) {
  if (override) return override;
  try {
    return require('expo-secure-store');
  } catch (_err) {
    return null;
  }
}

export function sanitizeSecureKey(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'primary';
}

export function getTokenSecureKey(profileId = 'primary') {
  return `semaphore_token_${sanitizeSecureKey(profileId)}`;
}

export async function isSecureStoreAvailable({ secureStore } = {}) {
  const mod = getSecureStoreModule(secureStore);
  if (!mod || typeof mod.isAvailableAsync !== 'function') {
    return false;
  }
  try {
    return Boolean(await mod.isAvailableAsync());
  } catch (_err) {
    return false;
  }
}

export async function saveSecureValue(key, value, { secureStore } = {}) {
  const safeKey = sanitizeSecureKey(key);
  const strValue = String(value ?? '');
  const mod = getSecureStoreModule(secureStore);
  const available = await isSecureStoreAvailable({ secureStore: mod });

  if (available && typeof mod.setItemAsync === 'function') {
    await mod.setItemAsync(safeKey, strValue);
    // Ensure no plaintext copy remains in AsyncStorage fallback
    try {
      await AsyncStorage.removeItem(`@secure_fallback_${safeKey}`);
    } catch (_err) {
      // ignore cleanup error
    }
    return { encrypted: true };
  }

  await AsyncStorage.setItem(`@secure_fallback_${safeKey}`, strValue);
  return { encrypted: false };
}

export async function getSecureValue(key, { secureStore } = {}) {
  const safeKey = sanitizeSecureKey(key);
  const mod = getSecureStoreModule(secureStore);
  const available = await isSecureStoreAvailable({ secureStore: mod });

  if (available && typeof mod.getItemAsync === 'function') {
    const val = await mod.getItemAsync(safeKey);
    if (val !== null && val !== undefined) {
      return val;
    }
    // Check fallback once and migrate if present
    const fallbackVal = await AsyncStorage.getItem(`@secure_fallback_${safeKey}`);
    if (fallbackVal !== null && fallbackVal !== undefined) {
      await mod.setItemAsync(safeKey, fallbackVal);
      await AsyncStorage.removeItem(`@secure_fallback_${safeKey}`);
      return fallbackVal;
    }
    return null;
  }

  return AsyncStorage.getItem(`@secure_fallback_${safeKey}`);
}

export async function deleteSecureValue(key, { secureStore } = {}) {
  const safeKey = sanitizeSecureKey(key);
  const mod = getSecureStoreModule(secureStore);
  const available = await isSecureStoreAvailable({ secureStore: mod });

  if (available && typeof mod.deleteItemAsync === 'function') {
    try {
      await mod.deleteItemAsync(safeKey);
    } catch (_err) {
      // ignore if key does not exist
    }
  }
  try {
    await AsyncStorage.removeItem(`@secure_fallback_${safeKey}`);
  } catch (_err) {
    // ignore cleanup error
  }
}
