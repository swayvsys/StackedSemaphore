import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_THEME_ID as THEME_DEFAULT_ID,
  THEME_LIST,
} from '../theme/colors';
import {
  DEFAULT_LANGUAGE as I18N_DEFAULT_LANGUAGE,
  VALID_LANGUAGE_IDS as I18N_VALID_LANGUAGE_IDS,
} from '../i18n/translations';
import {
  getTokenSecureKey,
  saveSecureValue,
  getSecureValue,
  deleteSecureValue,
} from './secureStorage';

const STORAGE_KEYS = {
  SERVER_URL: '@semaphore_server_url',
  LEGACY_API_TOKEN: '@semaphore_api_token',
  ACTIVE_PROJECT_ID: '@semaphore_active_project_id',
  WIREGUARD_ENABLED: '@semaphore_wireguard_enabled',
  WIREGUARD_TUNNEL_NAME: '@semaphore_wireguard_tunnel_name',
  THEME_ID: '@semaphore_theme_id',
  LANGUAGE: '@semaphore_language',
  SERVER_PROFILES: '@semaphore_server_profiles',
  ACTIVE_PROFILE_ID: '@semaphore_active_profile_id',
  APP_LOCK_SETTINGS: '@semaphore_app_lock_settings',
  TASK_ALERT_SETTINGS: '@semaphore_task_alert_settings',
  PINNED_TEMPLATES: '@semaphore_pinned_templates',
  POLLING_SETTINGS: '@semaphore_polling_settings',
};

export const VALID_DASHBOARD_INTERVALS = [2, 3, 5, 10];
export const VALID_LOG_INTERVALS = [1, 1.5, 2, 3];
export const DEFAULT_POLLING_SETTINGS = {
  dashboardSeconds: 3,
  logSeconds: 1.5,
};

export const VALID_APP_LOCK_TIMEOUTS = [0, 60, 300];
export const DEFAULT_APP_LOCK_SETTINGS = {
  enabled: false,
  timeoutSeconds: 0,
};

export const DEFAULT_TASK_ALERT_SETTINGS = {
  enabled: true,
  vibrate: true,
  systemNotification: false,
};

export const DEFAULT_WIREGUARD_TUNNEL = '';
export const DEFAULT_THEME_ID = THEME_DEFAULT_ID;
export const VALID_THEME_IDS = THEME_LIST.map((t) => t.id);
export const DEFAULT_LANGUAGE = I18N_DEFAULT_LANGUAGE;
export const VALID_LANGUAGE_IDS = I18N_VALID_LANGUAGE_IDS;

/**
 * Normalizes a Semaphore server URL by trimming whitespace, inferring http:// for
 * local/private IPs or localhost and https:// otherwise, and stripping trailing slashes.
 */
export function normalizeServerUrl(url) {
  if (!url) return '';
  let cleaned = String(url).trim();
  if (!cleaned) return '';

  if (!/^https?:\/\//i.test(cleaned)) {
    if (
      /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|localhost|127\.0\.0\.1)(:\d+)?/i.test(
        cleaned
      )
    ) {
      cleaned = `http://${cleaned}`;
    } else {
      cleaned = `https://${cleaned}`;
    }
  }

  return cleaned.replace(/\/+$/, '');
}

/**
 * Strips outer quotes, whitespace, and accidental duplicate "Bearer " prefix.
 */
export function sanitizeToken(token) {
  if (!token) return '';
  let clean = String(token).trim().replace(/^["']|["']$/g, '');
  if (clean.toLowerCase().startsWith('bearer ')) {
    clean = clean.slice(7).trim();
  }
  return clean.replace(/^["']|["']$/g, '').trim();
}

/**
 * Derives a short host label from a URL without relying on global `new URL()`.
 */
export function deriveHostLabel(serverUrl, fallback = 'semaphore') {
  const raw = String(serverUrl || '').trim();
  if (!raw) return fallback;
  const match = /^https?:\/\/([^/:?#]+)/i.exec(raw);
  const host = match ? match[1] : raw.split(/[/:?#]/)[0];
  return host && host.trim() ? host.trim() : fallback;
}

export async function saveServerUrl(url) {
  const normalized = normalizeServerUrl(url);
  await AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, normalized);
  return normalized;
}

export async function getServerUrl() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL);
    return raw && raw.trim() ? normalizeServerUrl(raw) : '';
  } catch (_err) {
    return '';
  }
}

export async function saveApiToken(token, { profileId = 'primary', secureStore } = {}) {
  const clean = sanitizeToken(token);
  if (!clean) {
    await deleteSecureValue(getTokenSecureKey(profileId), { secureStore });
    await AsyncStorage.removeItem(STORAGE_KEYS.LEGACY_API_TOKEN);
    return '';
  }
  await saveSecureValue(getTokenSecureKey(profileId), clean, { secureStore });
  // Ensure legacy plaintext token copy is removed
  try {
    await AsyncStorage.removeItem(STORAGE_KEYS.LEGACY_API_TOKEN);
  } catch (_err) {
    // ignore cleanup error
  }
  return clean;
}

export async function getApiToken({ profileId = 'primary', secureStore } = {}) {
  try {
    const secureVal = await getSecureValue(getTokenSecureKey(profileId), {
      secureStore,
    });
    if (secureVal && secureVal.trim()) {
      return sanitizeToken(secureVal);
    }

    // Migrate legacy plaintext token from v0.0.1 into encrypted storage
    const legacyVal = await AsyncStorage.getItem(STORAGE_KEYS.LEGACY_API_TOKEN);
    if (legacyVal && legacyVal.trim()) {
      const clean = sanitizeToken(legacyVal);
      await saveSecureValue(getTokenSecureKey(profileId), clean, { secureStore });
      await AsyncStorage.removeItem(STORAGE_KEYS.LEGACY_API_TOKEN);
      return clean;
    }

    return '';
  } catch (_err) {
    return '';
  }
}

export async function loadCredentials({ secureStore } = {}) {
  const activeProfileId =
    (await AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID)) || 'primary';
  const [serverUrl, apiToken] = await Promise.all([
    getServerUrl(),
    getApiToken({ profileId: activeProfileId, secureStore }),
  ]);
  return { serverUrl, apiToken };
}

export async function clearCredentials({ secureStore } = {}) {
  const activeProfileId =
    (await AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID)) || 'primary';
  await Promise.all([
    AsyncStorage.multiRemove([
      STORAGE_KEYS.SERVER_URL,
      STORAGE_KEYS.LEGACY_API_TOKEN,
      STORAGE_KEYS.ACTIVE_PROJECT_ID,
      STORAGE_KEYS.SERVER_PROFILES,
      STORAGE_KEYS.ACTIVE_PROFILE_ID,
    ]),
    deleteSecureValue(getTokenSecureKey('primary'), { secureStore }),
    deleteSecureValue(getTokenSecureKey(activeProfileId), { secureStore }),
  ]);
}

export async function saveActiveProjectId(projectId) {
  const val = projectId === null || projectId === undefined ? '' : String(projectId);
  if (!val) {
    await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_PROJECT_ID);
    return '';
  }
  await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROJECT_ID, val);
  return val;
}

export async function getActiveProjectId() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_PROJECT_ID);
    return raw && raw.trim() ? raw.trim() : '';
  } catch (_err) {
    return '';
  }
}

/* -------------------------------------------------------------------------- */
/* Multi-Server Profiles (metadata in AsyncStorage, tokens in SecureStore)    */
/* -------------------------------------------------------------------------- */

async function saveProfilesMetadata(profiles) {
  const safeList = (Array.isArray(profiles) ? profiles : []).map((p) => ({
    id: String(p.id),
    label: String(p.label || '').trim() || deriveHostLabel(p.serverUrl),
    serverUrl: normalizeServerUrl(p.serverUrl),
    wireGuardTunnelName: String(p.wireGuardTunnelName || '').trim(),
  }));
  await AsyncStorage.setItem(
    STORAGE_KEYS.SERVER_PROFILES,
    JSON.stringify(safeList)
  );
  return safeList;
}

/**
 * Loads all saved server profiles (metadata + encrypted token hydrated from SecureStore).
 * Auto-migrates legacy single-server credentials into `profile-primary`.
 */
export async function loadServerProfiles({ secureStore } = {}) {
  let metadataList = [];
  let activeProfileId = '';

  try {
    const [rawProfiles, rawActiveId] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.SERVER_PROFILES),
      AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID),
    ]);
    if (rawProfiles) {
      const parsed = JSON.parse(rawProfiles);
      if (Array.isArray(parsed)) {
        metadataList = parsed.filter((p) => p && p.id && p.serverUrl);
      }
    }
    if (rawActiveId && rawActiveId.trim()) {
      activeProfileId = rawActiveId.trim();
    }
  } catch (_err) {
    metadataList = [];
  }

  // Hydrate encrypted tokens from SecureStore
  const profiles = [];
  for (const meta of metadataList) {
    const token = await getApiToken({ profileId: meta.id, secureStore });
    if (token) {
      profiles.push({
        id: String(meta.id),
        label: String(meta.label || '').trim() || deriveHostLabel(meta.serverUrl),
        serverUrl: normalizeServerUrl(meta.serverUrl),
        apiToken: token,
        wireGuardTunnelName: String(meta.wireGuardTunnelName || '').trim(),
      });
    }
  }

  // Migrate single-server v0.0.1 credentials if no profiles exist yet
  if (profiles.length === 0) {
    const [url, token, wgTunnel] = await Promise.all([
      getServerUrl(),
      getApiToken({ profileId: 'primary', secureStore }),
      getWireGuardTunnelName(),
    ]);
    if (url && token) {
      const migratedId = 'profile-primary';
      await saveApiToken(token, { profileId: migratedId, secureStore });
      const migrated = {
        id: migratedId,
        label: deriveHostLabel(url),
        serverUrl: normalizeServerUrl(url),
        apiToken: token,
        wireGuardTunnelName: String(wgTunnel || '').trim(),
      };
      await Promise.all([
        saveProfilesMetadata([migrated]),
        AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, migrated.id),
      ]);
      return { profiles: [migrated], activeProfileId: migrated.id };
    }
    return { profiles: [], activeProfileId: '' };
  }

  if (!profiles.some((p) => p.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
    await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, activeProfileId);
  }

  return { profiles, activeProfileId };
}

/**
 * Adds or updates a server profile. Stores token encrypted in SecureStore only.
 */
export async function upsertServerProfile(profile, { secureStore } = {}) {
  const cleanUrl = normalizeServerUrl(profile?.serverUrl || '');
  const cleanToken = sanitizeToken(profile?.apiToken || '');
  if (!cleanUrl || !cleanToken) {
    throw new Error('Server URL and API token are required.');
  }

  const { profiles } = await loadServerProfiles({ secureStore });
  const id =
    (profile?.id && String(profile.id).trim()) ||
    `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const savedProfile = {
    id,
    label: String(profile?.label || '').trim() || deriveHostLabel(cleanUrl),
    serverUrl: cleanUrl,
    apiToken: cleanToken,
    wireGuardTunnelName: String(profile?.wireGuardTunnelName || '').trim(),
  };

  await saveApiToken(cleanToken, { profileId: id, secureStore });

  const existingIdx = profiles.findIndex((p) => p.id === id);
  const nextProfiles =
    existingIdx >= 0
      ? profiles.map((p, idx) => (idx === existingIdx ? savedProfile : p))
      : [...profiles, savedProfile];

  await saveProfilesMetadata(nextProfiles);
  return { profiles: nextProfiles, savedProfile };
}

/**
 * Sets the active server profile and syncs active serverUrl & WireGuard tunnel name.
 */
export async function setActiveServerProfile(profileId, { secureStore } = {}) {
  const { profiles } = await loadServerProfiles({ secureStore });
  const target = profiles.find((p) => p.id === profileId);
  if (!target) return null;

  await Promise.all([
    AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, target.id),
    saveServerUrl(target.serverUrl),
    saveApiToken(target.apiToken, { profileId: target.id, secureStore }),
  ]);

  if (target.wireGuardTunnelName) {
    await saveWireGuardTunnelName(target.wireGuardTunnelName);
  }
  return target;
}

/**
 * Deletes a saved server profile and removes its encrypted token from SecureStore.
 */
export async function deleteServerProfile(profileId, { secureStore } = {}) {
  const { profiles, activeProfileId } = await loadServerProfiles({ secureStore });
  const nextProfiles = profiles.filter((p) => p.id !== profileId);
  await Promise.all([
    saveProfilesMetadata(nextProfiles),
    deleteSecureValue(getTokenSecureKey(profileId), { secureStore }),
  ]);

  if (nextProfiles.length === 0) {
    await clearCredentials({ secureStore });
    return { profiles: [], activeProfileId: '', activeProfile: null };
  }

  if (activeProfileId === profileId) {
    const fallback = nextProfiles[0];
    await setActiveServerProfile(fallback.id, { secureStore });
    return {
      profiles: nextProfiles,
      activeProfileId: fallback.id,
      activeProfile: fallback,
    };
  }

  const activeProfile =
    nextProfiles.find((p) => p.id === activeProfileId) || nextProfiles[0];
  return {
    profiles: nextProfiles,
    activeProfileId: activeProfile.id,
    activeProfile,
  };
}

/* -------------------------------------------------------------------------- */
/* WireGuard, Theme, Language, App Lock & Task Alerts                         */
/* -------------------------------------------------------------------------- */

export async function saveWireGuardEnabled(enabled) {
  const boolVal = Boolean(enabled);
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.WIREGUARD_ENABLED,
      boolVal ? 'true' : 'false'
    );
  } catch (_err) {
    // ignore storage errors
  }
  return boolVal;
}

export async function getWireGuardEnabled() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.WIREGUARD_ENABLED);
    if (raw === null) return false;
    return raw === 'true';
  } catch (_err) {
    return false;
  }
}

export async function saveWireGuardTunnelName(name) {
  const cleaned = String(name || '').trim();
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.WIREGUARD_TUNNEL_NAME, cleaned);
  } catch (_err) {
    // ignore storage errors
  }
  return cleaned;
}

export async function getWireGuardTunnelName() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.WIREGUARD_TUNNEL_NAME);
    if (raw === null) return DEFAULT_WIREGUARD_TUNNEL;
    return raw.trim();
  } catch (_err) {
    return DEFAULT_WIREGUARD_TUNNEL;
  }
}

export async function loadWireGuardSettings() {
  const [enabled, tunnelName] = await Promise.all([
    getWireGuardEnabled(),
    getWireGuardTunnelName(),
  ]);
  return { enabled, tunnelName };
}

export async function saveThemeId(themeId) {
  const valid = VALID_THEME_IDS.includes(themeId) ? themeId : DEFAULT_THEME_ID;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.THEME_ID, valid);
  } catch (_err) {
    // ignore storage errors
  }
  return valid;
}

export async function getThemeId() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.THEME_ID);
    if (raw && VALID_THEME_IDS.includes(raw)) {
      return raw;
    }
    return DEFAULT_THEME_ID;
  } catch (_err) {
    return DEFAULT_THEME_ID;
  }
}

export async function saveLanguage(language) {
  const valid = VALID_LANGUAGE_IDS.includes(language) ? language : DEFAULT_LANGUAGE;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.LANGUAGE, valid);
  } catch (_err) {
    // ignore storage errors
  }
  return valid;
}

export async function getLanguage() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (raw && VALID_LANGUAGE_IDS.includes(raw)) {
      return raw;
    }
    return DEFAULT_LANGUAGE;
  } catch (_err) {
    return DEFAULT_LANGUAGE;
  }
}

export function normalizeAppLockSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const parsedTimeout = Number(src.timeoutSeconds);
  return {
    enabled: Boolean(src.enabled),
    timeoutSeconds: VALID_APP_LOCK_TIMEOUTS.includes(parsedTimeout)
      ? parsedTimeout
      : DEFAULT_APP_LOCK_SETTINGS.timeoutSeconds,
  };
}

export async function loadAppLockSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.APP_LOCK_SETTINGS);
    if (!raw) return { ...DEFAULT_APP_LOCK_SETTINGS };
    return normalizeAppLockSettings(JSON.parse(raw));
  } catch (_err) {
    return { ...DEFAULT_APP_LOCK_SETTINGS };
  }
}

export async function saveAppLockSettings(partial) {
  const current = await loadAppLockSettings();
  const next = normalizeAppLockSettings({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.APP_LOCK_SETTINGS,
      JSON.stringify(next)
    );
  } catch (_err) {
    // ignore storage errors
  }
  return next;
}

export async function loadTaskAlertSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.TASK_ALERT_SETTINGS);
    if (!raw) return { ...DEFAULT_TASK_ALERT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      enabled:
        typeof parsed?.enabled === 'boolean'
          ? parsed.enabled
          : DEFAULT_TASK_ALERT_SETTINGS.enabled,
      vibrate:
        typeof parsed?.vibrate === 'boolean'
          ? parsed.vibrate
          : DEFAULT_TASK_ALERT_SETTINGS.vibrate,
      systemNotification:
        typeof parsed?.systemNotification === 'boolean'
          ? parsed.systemNotification
          : DEFAULT_TASK_ALERT_SETTINGS.systemNotification,
    };
  } catch (_err) {
    return { ...DEFAULT_TASK_ALERT_SETTINGS };
  }
}

export async function saveTaskAlertSettings(partial) {
  const current = await loadTaskAlertSettings();
  const next = {
    enabled:
      typeof partial?.enabled === 'boolean' ? partial.enabled : current.enabled,
    vibrate:
      typeof partial?.vibrate === 'boolean' ? partial.vibrate : current.vibrate,
    systemNotification:
      typeof partial?.systemNotification === 'boolean'
        ? partial.systemNotification
        : current.systemNotification,
  };
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.TASK_ALERT_SETTINGS,
      JSON.stringify(next)
    );
  } catch (_err) {
    // ignore storage errors
  }
  return next;
}

/* -------------------------------------------------------------------------- */
/* Pinned Templates & Configurable Polling Intervals                          */
/* -------------------------------------------------------------------------- */

async function loadAllPinnedTemplatesMap() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PINNED_TEMPLATES);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_err) {
    return {};
  }
}

export async function loadPinnedTemplates(projectKey) {
  if (!projectKey) return [];
  const map = await loadAllPinnedTemplatesMap();
  const list = map[String(projectKey)];
  return Array.isArray(list) ? list.map(String) : [];
}

export async function togglePinnedTemplate(projectKey, templateId) {
  if (!projectKey || templateId === undefined || templateId === null) return [];
  const key = String(projectKey);
  const tid = String(templateId);
  const map = await loadAllPinnedTemplatesMap();
  const current = Array.isArray(map[key]) ? map[key].map(String) : [];
  const next = current.includes(tid)
    ? current.filter((id) => id !== tid)
    : [...current, tid];
  map[key] = next;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.PINNED_TEMPLATES, JSON.stringify(map));
  } catch (_err) {
    // ignore storage errors
  }
  return next;
}

export function normalizePollingSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const dash = Number(src.dashboardSeconds);
  const log = Number(src.logSeconds);
  return {
    dashboardSeconds: VALID_DASHBOARD_INTERVALS.includes(dash)
      ? dash
      : DEFAULT_POLLING_SETTINGS.dashboardSeconds,
    logSeconds: VALID_LOG_INTERVALS.includes(log)
      ? log
      : DEFAULT_POLLING_SETTINGS.logSeconds,
  };
}

export async function loadPollingSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.POLLING_SETTINGS);
    if (!raw) return { ...DEFAULT_POLLING_SETTINGS };
    return normalizePollingSettings(JSON.parse(raw));
  } catch (_err) {
    return { ...DEFAULT_POLLING_SETTINGS };
  }
}

export async function savePollingSettings(partial) {
  const current = await loadPollingSettings();
  const next = normalizePollingSettings({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.POLLING_SETTINGS,
      JSON.stringify(next)
    );
  } catch (_err) {
    // ignore storage errors
  }
  return next;
}
