import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  TextInput,
  Platform,
  ActivityIndicator,
} from 'react-native';
import {
  Server,
  Globe,
  Moon,
  Check,
  Shield,
  ExternalLink,
  Terminal,
  Cpu,
  LogOut,
  Edit3,
  RefreshCw,
  Info,
  Lock,
  Plus,
  Trash2,
  Bell,
  Clock,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { testConnection } from '../services/semaphoreApi';
import { isSecureStoreAvailable } from '../services/secureStorage';
import {
  VALID_DASHBOARD_INTERVALS,
  VALID_LOG_INTERVALS,
  DEFAULT_POLLING_SETTINGS,
} from '../services/storage';
import {
  getBiometricCapabilities,
  authenticateWithBiometrics,
} from '../services/appLock';
import {
  isNativeTaskNotifierAvailable,
  requestNotificationPermission,
} from '../services/taskNotifier';

const APP_LOCK_TIMEOUT_OPTIONS = [
  { seconds: 0, labelKey: 'appLock.timeoutImmediate' },
  { seconds: 60, labelKey: 'appLock.timeout1m' },
  { seconds: 300, labelKey: 'appLock.timeout5m' },
];

function maskToken(token) {
  const raw = String(token || '');
  if (!raw) return '—';
  if (raw.length <= 8) return '••••••••';
  return `${raw.slice(0, 4)}••••••${raw.slice(-4)}`;
}

export default function SettingsScreen({
  serverUrl = '',
  apiToken = '',
  projectCount = 0,
  serverProfiles = [],
  activeProfileId = '',
  onSelectServerProfile,
  onAddServerProfile,
  onDeleteServerProfile,
  wireGuardEnabled = false,
  wireGuardTunnelName = '',
  vpnAvailable = false,
  vpnActive = false,
  onChangeWireGuardEnabled,
  onChangeWireGuardTunnelName,
  onOpenWireGuardApp,
  appLockSettings = { enabled: false, timeoutSeconds: 0 },
  onChangeAppLockSettings,
  taskAlertSettings = { enabled: true, vibrate: true, systemNotification: false },
  onChangeTaskAlertSettings,
  pollingSettings = DEFAULT_POLLING_SETTINGS,
  onChangePollingSettings,
  onEditServer,
  onDisconnect,
}) {
  const { themeId, setThemeId, themes, colors, cardRadius } = useTheme();
  const { language, setLanguage, languages, t } = useI18n();

  const [tunnelDraft, setTunnelDraft] = useState(wireGuardTunnelName);
  const [tunnelSaved, setTunnelSaved] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [keystoreEncrypted, setKeystoreEncrypted] = useState(null);
  const notifierAvailable = isNativeTaskNotifierAvailable();

  const monoFont = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

  useEffect(() => {
    let active = true;
    isSecureStoreAvailable().then((avail) => {
      if (active) setKeystoreEncrypted(avail);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveTunnelName = () => {
    const cleaned = String(tunnelDraft || '').trim();
    setTunnelDraft(cleaned);
    onChangeWireGuardTunnelName?.(cleaned);
    setTunnelSaved(true);
    setTimeout(() => setTunnelSaved(false), 2000);
  };

  const handleTestConnection = async () => {
    if (testingConn) return;
    setTestingConn(true);
    setTestResult(null);
    try {
      const res = await testConnection({ serverUrl, apiToken });
      if (res.ok) {
        setTestResult({
          ok: true,
          text: t('settings.testSuccess', { count: res.projects.length }),
        });
      } else {
        setTestResult({
          ok: false,
          text: t('settings.testFailed', { error: res.error || 'Error' }),
        });
      }
    } finally {
      setTestingConn(false);
    }
  };

  const handleToggleAppLock = async (nextEnabled) => {
    if (!onChangeAppLockSettings) return;
    if (!nextEnabled) {
      await onChangeAppLockSettings({ enabled: false });
      return;
    }
    const caps = await getBiometricCapabilities();
    if (!caps.supported && !caps.enrolled) {
      Alert.alert(t('appLock.title'), t('appLock.unavailable'));
      return;
    }
    const auth = await authenticateWithBiometrics({
      promptMessage: t('appLock.promptMessage'),
      cancelLabel: t('common.cancel'),
      fallbackLabel: t('appLock.fallbackLabel'),
    });
    if (!auth.success) {
      Alert.alert(
        t('appLock.title'),
        auth.error === 'not_enrolled'
          ? t('appLock.notEnrolled')
          : t('appLock.failed')
      );
      return;
    }
    await onChangeAppLockSettings({ enabled: true });
  };

  const handleToggleSystemNotification = async (nextEnabled) => {
    if (!onChangeTaskAlertSettings) return;
    if (!nextEnabled) {
      await onChangeTaskAlertSettings({ systemNotification: false });
      return;
    }
    if (!notifierAvailable) {
      Alert.alert(t('settings.alertsTitle'), t('settings.alertsSystemApkOnly'));
      return;
    }
    const granted = await requestNotificationPermission();
    if (!granted) {
      Alert.alert(t('settings.alertsTitle'), t('settings.alertsPermDenied'));
      return;
    }
    await onChangeTaskAlertSettings({ systemNotification: true });
  };

  const handleConfirmDeleteProfile = (profile) => {
    Alert.alert(
      t('servers.deleteTitle'),
      t('servers.deleteBody', { label: profile.label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => onDeleteServerProfile?.(profile.id),
        },
      ]
    );
  };

  const handleConfirmDisconnect = () => {
    Alert.alert(
      t('settings.disconnectTitle'),
      t('settings.disconnectBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: () => onDisconnect?.(),
        },
      ]
    );
  };

  const standardThemes = themes.filter((item) => item.category === 'standard');
  const opsThemes = themes.filter((item) => item.category === 'ops');
  const retroThemes = themes.filter((item) => item.category === 'retro');

  const renderThemeOption = (option, idx, listLength) => {
    const isSelected = themeId === option.id;
    return (
      <TouchableOpacity
        key={option.id}
        onPress={() => setThemeId(option.id)}
        activeOpacity={0.75}
        style={{
          backgroundColor: isSelected ? colors.background : 'transparent',
          borderColor: isSelected ? colors.primary : colors.border,
          borderWidth: 1,
          marginBottom: idx < listLength - 1 ? 8 : 0,
        }}
        className="flex-row items-center justify-between px-3.5 py-3 rounded-xl"
      >
        <View className="flex-row items-center flex-1 pr-2">
          <View
            style={{
              borderColor: isSelected ? colors.primary : colors.subtleForeground,
              borderWidth: 2,
            }}
            className="w-4 h-4 rounded-full items-center justify-center mr-3"
          >
            {isSelected && (
              <View
                style={{ backgroundColor: colors.primary }}
                className="w-2 h-2 rounded-full"
              />
            )}
          </View>

          <View className="flex-1">
            <View className="flex-row items-center flex-wrap">
              <Text
                style={{
                  color: isSelected
                    ? colors.foreground
                    : colors.foregroundSecondary,
                }}
                className="text-xs font-semibold"
              >
                {option.name}
              </Text>
              {option.recommended && (
                <View
                  style={{
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                    borderWidth: 1,
                  }}
                  className="ml-2 px-1.5 py-0.5 rounded"
                >
                  <Text
                    style={{ color: colors.primary }}
                    className="text-[9px] font-bold"
                  >
                    {t('common.defaultBadge')}
                  </Text>
                </View>
              )}
              {option.badge && (
                <View
                  style={{
                    backgroundColor: option.colors.primarySoft,
                    borderColor: option.colors.primaryBorder,
                    borderWidth: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                  }}
                  className="ml-2 px-1.5 py-0.5 rounded"
                >
                  {option.isTerminal && (
                    <Terminal size={9} color={option.colors.primary} />
                  )}
                  <Text
                    style={{ color: option.colors.primary }}
                    className="text-[9px] font-bold"
                  >
                    {option.badge}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={{ color: colors.mutedForeground }}
              className="text-[11px] mt-0.5"
            >
              {t(`theme.${option.id}.subtitle`)}
            </Text>

            {option.terminal && (
              <View
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: option.colors.background,
                  borderColor: option.colors.border,
                  borderWidth: 1,
                  borderRadius: 6,
                  paddingHorizontal: 7,
                  paddingVertical: 2.5,
                  marginTop: 6,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: monoFont,
                    fontSize: 9.5,
                    color: option.colors.mutedForeground,
                  }}
                >
                  <Text style={{ color: option.colors.primary }}>
                    {option.terminal.promptHost}
                  </Text>
                  {option.terminal.promptPath}
                </Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 5, marginTop: 6 }}>
              {option.swatches.map((swatch, swatchIdx) => (
                <View
                  key={`${option.id}-swatch-${swatchIdx}`}
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: swatch,
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.22)',
                  }}
                />
              ))}
            </View>
          </View>
        </View>

        {isSelected && <Check size={16} color={colors.primary} />}
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Screen Header */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
        }}
      >
        <Text
          style={{ color: colors.foreground, fontFamily: monoFont }}
          className="text-base font-bold"
        >
          {t('settings.title')}
        </Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs mt-0.5">
          {t('settings.subtitle')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Multi-Server Profiles & Active Connection */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View className="flex-row items-center justify-between mb-1.5">
            <View style={{ gap: 8 }} className="flex-row items-center">
              <Server size={16} color={colors.primary} />
              <Text
                style={{ color: colors.foreground }}
                className="text-sm font-bold"
              >
                {t('settings.serversTitle')}
              </Text>
            </View>
            {onAddServerProfile && (
              <TouchableOpacity
                onPress={onAddServerProfile}
                activeOpacity={0.75}
                style={{
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  gap: 4,
                }}
                className="flex-row items-center"
              >
                <Plus size={12} color={colors.primary} />
                <Text
                  style={{ color: colors.primary, fontSize: 10.5, fontWeight: '700' }}
                >
                  {t('servers.addServer')}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mb-3 leading-4"
          >
            {t('settings.serversDesc')}
          </Text>

          {serverProfiles.length > 0 && (
            <View style={{ gap: 8, marginBottom: 12 }}>
              {serverProfiles.map((profile) => {
                const isActive = String(profile.id) === String(activeProfileId);
                return (
                  <TouchableOpacity
                    key={`prof-${profile.id}`}
                    onPress={() => onSelectServerProfile?.(profile)}
                    activeOpacity={0.75}
                    style={{
                      backgroundColor: isActive ? colors.background : 'transparent',
                      borderColor: isActive ? colors.primary : colors.border,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                    }}
                    className="flex-row items-center justify-between"
                  >
                    <View className="flex-1 pr-2">
                      <View style={{ gap: 6 }} className="flex-row items-center">
                        <Text
                          numberOfLines={1}
                          style={{
                            color: colors.foreground,
                            fontFamily: monoFont,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          {profile.label}
                        </Text>
                        {isActive && (
                          <View
                            style={{
                              backgroundColor: colors.successSoft,
                              borderColor: colors.successBorder,
                              borderWidth: 1,
                              borderRadius: 4,
                              paddingHorizontal: 5,
                              paddingVertical: 1,
                            }}
                          >
                            <Text
                              style={{
                                color: colors.success,
                                fontFamily: monoFont,
                                fontSize: 8.5,
                                fontWeight: '700',
                              }}
                            >
                              {t('servers.activeBadge')}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.mutedForeground,
                          fontFamily: monoFont,
                          fontSize: 10.5,
                        }}
                        className="mt-0.5"
                      >
                        {profile.serverUrl}
                      </Text>
                    </View>
                    <View style={{ gap: 8 }} className="flex-row items-center">
                      {isActive && <Check size={15} color={colors.primary} />}
                      {onDeleteServerProfile && serverProfiles.length > 1 && (
                        <TouchableOpacity
                          onPress={() => handleConfirmDeleteProfile(profile)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Trash2 size={14} color={colors.destructive} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Active server summary */}
          <View
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 12,
              padding: 12,
              gap: 8,
            }}
            className="mb-3"
          >
            <View className="flex-row justify-between">
              <Text style={{ color: colors.mutedForeground }} className="text-xs">
                {t('settings.serverHost')}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: colors.foreground,
                  fontFamily: monoFont,
                  flexShrink: 1,
                  marginLeft: 12,
                }}
                className="text-xs font-semibold"
              >
                {serverUrl || '—'}
              </Text>
            </View>
            <View className="flex-row justify-between">
              <Text style={{ color: colors.mutedForeground }} className="text-xs">
                {t('settings.serverToken')}
              </Text>
              <Text
                style={{
                  color: colors.foregroundSecondary,
                  fontFamily: monoFont,
                }}
                className="text-xs"
              >
                {maskToken(apiToken)}
              </Text>
            </View>
            <View className="flex-row justify-between">
              <Text style={{ color: colors.mutedForeground }} className="text-xs">
                {t('settings.serverProjects')}
              </Text>
              <Text
                style={{ color: colors.primary, fontFamily: monoFont }}
                className="text-xs font-bold"
              >
                {projectCount}
              </Text>
            </View>
          </View>

          {testResult ? (
            <View
              style={{
                backgroundColor: testResult.ok
                  ? colors.successSoft
                  : 'rgba(229, 84, 84, 0.14)',
                borderColor: testResult.ok
                  ? colors.successBorder
                  : 'rgba(229, 84, 84, 0.42)',
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
              className="mb-3"
            >
              <Text
                style={{
                  color: testResult.ok ? colors.success : colors.destructive,
                  fontFamily: monoFont,
                  fontSize: 11,
                }}
              >
                {testResult.text}
              </Text>
            </View>
          ) : null}

          <View style={{ gap: 8 }} className="flex-row mb-2">
            <TouchableOpacity
              onPress={handleTestConnection}
              disabled={testingConn}
              activeOpacity={0.78}
              style={{
                flex: 1,
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 10,
                gap: 6,
              }}
              className="flex-row items-center justify-center"
            >
              {testingConn ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <RefreshCw size={14} color={colors.primary} />
              )}
              <Text
                style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}
              >
                {t('settings.testConnection')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onEditServer}
              activeOpacity={0.78}
              style={{
                flex: 1,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 10,
                gap: 6,
              }}
              className="flex-row items-center justify-center"
            >
              <Edit3 size={14} color={colors.foreground} />
              <Text
                style={{
                  color: colors.foreground,
                  fontSize: 12,
                  fontWeight: '600',
                }}
              >
                {t('settings.editServer')}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={handleConfirmDisconnect}
            activeOpacity={0.78}
            style={{
              backgroundColor: 'rgba(229, 84, 84, 0.12)',
              borderColor: 'rgba(229, 84, 84, 0.35)',
              borderWidth: 1,
              borderRadius: 12,
              paddingVertical: 10,
              gap: 6,
            }}
            className="flex-row items-center justify-center"
          >
            <LogOut size={14} color={colors.destructive} />
            <Text
              style={{
                color: colors.destructive,
                fontSize: 12,
                fontWeight: '700',
              }}
            >
              {t('settings.disconnect')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 2. Security: Keystore & Biometric App Lock */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Lock size={16} color={colors.primary} />
            <Text
              style={{ color: colors.foreground }}
              className="text-sm font-bold"
            >
              {t('settings.securityTitle')}
            </Text>
          </View>

          {keystoreEncrypted !== null && (
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: keystoreEncrypted
                  ? colors.successSoft
                  : colors.warningSoft,
                borderColor: keystoreEncrypted
                  ? colors.successBorder
                  : colors.warningBorder,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 3,
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  color: keystoreEncrypted ? colors.success : colors.warning,
                  fontSize: 10.5,
                  fontWeight: '700',
                }}
              >
                {keystoreEncrypted
                  ? t('settings.keystoreActive')
                  : t('settings.keystoreFallback')}
              </Text>
            </View>
          )}

          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-1 pr-3">
              <Text
                style={{ color: colors.foreground }}
                className="text-xs font-bold mb-0.5"
              >
                {t('appLock.title')}
              </Text>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-[11px] leading-4"
              >
                {t('appLock.desc')}
              </Text>
            </View>
            <Switch
              value={Boolean(appLockSettings?.enabled)}
              onValueChange={handleToggleAppLock}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={
                appLockSettings?.enabled
                  ? colors.foreground
                  : colors.mutedForeground
              }
            />
          </View>

          {appLockSettings?.enabled && (
            <View style={{ marginTop: 10 }}>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-[11px] font-semibold mb-1.5"
              >
                {t('appLock.timeoutLabel')}
              </Text>
              <View style={{ gap: 6 }} className="flex-row flex-wrap">
                {APP_LOCK_TIMEOUT_OPTIONS.map((opt) => {
                  const selected = Number(appLockSettings.timeoutSeconds) === opt.seconds;
                  return (
                    <TouchableOpacity
                      key={`lock-${opt.seconds}`}
                      onPress={() =>
                        onChangeAppLockSettings?.({ timeoutSeconds: opt.seconds })
                      }
                      activeOpacity={0.75}
                      style={{
                        backgroundColor: selected
                          ? colors.primarySoftStrong
                          : colors.background,
                        borderColor: selected ? colors.primary : colors.border,
                        borderWidth: 1,
                        borderRadius: 999,
                        paddingHorizontal: 11,
                        paddingVertical: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: selected
                            ? colors.primary
                            : colors.foregroundSecondary,
                          fontSize: 11,
                          fontWeight: selected ? '700' : '500',
                        }}
                      >
                        {t(opt.labelKey)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* 3. Task Completion Alerts (Tracker-free) */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-1.5">
            <Bell size={16} color={colors.primary} />
            <Text
              style={{ color: colors.foreground }}
              className="text-sm font-bold"
            >
              {t('settings.alertsTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mb-3 leading-4"
          >
            {t('settings.alertsDesc')}
          </Text>

          <View className="flex-row items-center justify-between mb-2">
            <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
              {t('settings.alertsEnable')}
            </Text>
            <Switch
              value={Boolean(taskAlertSettings?.enabled)}
              onValueChange={(val) =>
                onChangeTaskAlertSettings?.({ enabled: Boolean(val) })
              }
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={
                taskAlertSettings?.enabled
                  ? colors.foreground
                  : colors.mutedForeground
              }
            />
          </View>

          <View
            style={{ opacity: taskAlertSettings?.enabled ? 1 : 0.45 }}
            className="flex-row items-center justify-between mb-2"
          >
            <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
              {t('settings.alertsVibrate')}
            </Text>
            <Switch
              disabled={!taskAlertSettings?.enabled}
              value={Boolean(taskAlertSettings?.vibrate)}
              onValueChange={(val) =>
                onChangeTaskAlertSettings?.({ vibrate: Boolean(val) })
              }
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={
                taskAlertSettings?.vibrate
                  ? colors.foreground
                  : colors.mutedForeground
              }
            />
          </View>

          <View
            style={{
              opacity: taskAlertSettings?.enabled ? 1 : 0.45,
              borderTopWidth: 1,
              borderTopColor: colors.borderSubtle,
              paddingTop: 10,
              marginTop: 2,
            }}
            className="flex-row items-center justify-between"
          >
            <View className="flex-1 pr-3">
              <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                {t('settings.alertsSystem')}
              </Text>
              {!notifierAvailable && (
                <Text
                  style={{ color: colors.warning }}
                  className="text-[10.5px] mt-0.5"
                >
                  {t('settings.alertsSystemApkOnly')}
                </Text>
              )}
            </View>
            <Switch
              disabled={!taskAlertSettings?.enabled}
              value={Boolean(taskAlertSettings?.systemNotification)}
              onValueChange={handleToggleSystemNotification}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={
                taskAlertSettings?.systemNotification
                  ? colors.foreground
                  : colors.mutedForeground
              }
            />
          </View>
        </View>

        {/* 3b. Auto-Refresh Polling Intervals */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-1.5">
            <Clock size={16} color={colors.primary} />
            <Text
              style={{ color: colors.foreground }}
              className="text-sm font-bold"
            >
              {t('settings.pollingTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mb-3 leading-4"
          >
            {t('settings.pollingDesc')}
          </Text>

          <Text
            style={{ color: colors.foregroundSecondary }}
            className="text-[11px] font-semibold mb-1.5"
          >
            {t('settings.pollingDashboard')}
          </Text>
          <View style={{ gap: 6, marginBottom: 12 }} className="flex-row flex-wrap">
            {VALID_DASHBOARD_INTERVALS.map((sec) => {
              const selected = Number(pollingSettings?.dashboardSeconds) === sec;
              return (
                <TouchableOpacity
                  key={`dash-poll-${sec}`}
                  onPress={() =>
                    onChangePollingSettings?.({ dashboardSeconds: sec })
                  }
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: selected
                      ? colors.primarySoftStrong
                      : colors.background,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                  }}
                >
                  <Text
                    style={{
                      color: selected ? colors.primary : colors.foregroundSecondary,
                      fontFamily: monoFont,
                      fontSize: 11.5,
                      fontWeight: selected ? '700' : '500',
                    }}
                  >
                    {sec}s
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text
            style={{ color: colors.foregroundSecondary }}
            className="text-[11px] font-semibold mb-1.5"
          >
            {t('settings.pollingLogs')}
          </Text>
          <View style={{ gap: 6 }} className="flex-row flex-wrap">
            {VALID_LOG_INTERVALS.map((sec) => {
              const selected = Number(pollingSettings?.logSeconds) === sec;
              return (
                <TouchableOpacity
                  key={`log-poll-${sec}`}
                  onPress={() => onChangePollingSettings?.({ logSeconds: sec })}
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: selected
                      ? colors.primarySoftStrong
                      : colors.background,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                  }}
                >
                  <Text
                    style={{
                      color: selected ? colors.primary : colors.foregroundSecondary,
                      fontFamily: monoFont,
                      fontSize: 11.5,
                      fontWeight: selected ? '700' : '500',
                    }}
                  >
                    {sec}s
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 4. Language Switcher */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Globe size={16} color={colors.primary} />
            <Text
              style={{ color: colors.foreground }}
              className="text-sm font-bold"
            >
              {t('settings.languageTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mb-3 leading-5"
          >
            {t('settings.languageDesc')}
          </Text>

          {languages.map((lang, idx) => {
            const isSelected = language === lang.id;
            return (
              <TouchableOpacity
                key={lang.id}
                onPress={() => setLanguage(lang.id)}
                activeOpacity={0.75}
                style={{
                  backgroundColor: isSelected ? colors.background : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                  borderWidth: 1,
                  marginBottom: idx < languages.length - 1 ? 8 : 0,
                }}
                className="flex-row items-center justify-between px-3.5 py-3 rounded-xl"
              >
                <View className="flex-row items-center flex-1 pr-2">
                  <View
                    style={{
                      borderColor: isSelected
                        ? colors.primary
                        : colors.subtleForeground,
                      borderWidth: 2,
                    }}
                    className="w-4 h-4 rounded-full items-center justify-center mr-3"
                  >
                    {isSelected && (
                      <View
                        style={{ backgroundColor: colors.primary }}
                        className="w-2 h-2 rounded-full"
                      />
                    )}
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center">
                      <Text
                        style={{
                          color: isSelected
                            ? colors.foreground
                            : colors.foregroundSecondary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {lang.nativeName}
                      </Text>
                      {lang.id === 'en' && (
                        <View
                          style={{
                            backgroundColor: colors.primarySoft,
                            borderColor: colors.primaryBorder,
                            borderWidth: 1,
                          }}
                          className="ml-2 px-1.5 py-0.5 rounded"
                        >
                          <Text
                            style={{ color: colors.primary }}
                            className="text-[9px] font-bold"
                          >
                            {t('common.defaultBadge')}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] mt-0.5"
                    >
                      {lang.subtitle}
                    </Text>
                  </View>
                </View>
                {isSelected && <Check size={16} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 5. WireGuard VPN Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-3">
              <View style={{ gap: 8 }} className="flex-row items-center mb-1">
                <Shield
                  size={16}
                  color={vpnActive ? colors.success : colors.primary}
                />
                <Text
                  style={{ color: colors.foreground }}
                  className="text-sm font-bold"
                >
                  {t('settings.wgTitle')}
                </Text>
              </View>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs leading-4"
              >
                {t('settings.wgDesc')}
              </Text>
            </View>
            <Switch
              value={Boolean(wireGuardEnabled)}
              onValueChange={(val) => onChangeWireGuardEnabled?.(Boolean(val))}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={
                wireGuardEnabled ? colors.foreground : colors.mutedForeground
              }
            />
          </View>

          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: vpnAvailable
                ? vpnActive
                  ? colors.successSoft
                  : colors.primarySoft
                : colors.warningSoft,
              borderColor: vpnAvailable
                ? vpnActive
                  ? colors.successBorder
                  : colors.primaryBorder
                : colors.warningBorder,
              borderWidth: 1,
              borderRadius: 999,
              marginBottom: 12,
              paddingHorizontal: 10,
              paddingVertical: 3,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                color: vpnAvailable
                  ? vpnActive
                    ? colors.success
                    : colors.tag
                  : colors.warning,
              }}
            >
              {vpnAvailable
                ? vpnActive
                  ? t('settings.wgStatusActive')
                  : t('settings.wgStatusReady')
                : t('settings.wgStatusUnavailable')}
            </Text>
          </View>

          <Text
            style={{ color: colors.foreground }}
            className="text-xs font-semibold mb-1.5"
          >
            {t('settings.wgTunnelLabel')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={tunnelDraft}
              onChangeText={setTunnelDraft}
              onBlur={handleSaveTunnelName}
              placeholder={t('settings.wgTunnelPlaceholder')}
              placeholderTextColor={colors.subtleForeground}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
                color: colors.foreground,
                fontFamily: monoFont,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 13,
              }}
            />
            <TouchableOpacity
              onPress={handleSaveTunnelName}
              activeOpacity={0.75}
              style={{
                backgroundColor: tunnelSaved
                  ? colors.successSoft
                  : colors.primary,
                borderColor: tunnelSaved
                  ? colors.successBorder
                  : colors.primary,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {tunnelSaved ? (
                <>
                  <Check size={14} color={colors.success} />
                  <Text
                    style={{
                      color: colors.success,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {t('common.saved')}
                  </Text>
                </>
              ) : (
                <Text
                  style={{
                    color: colors.primaryForeground,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {t('common.save')}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text
            style={{ color: colors.mutedForeground }}
            className="text-[11px] leading-4 mt-3"
          >
            {t('settings.wgHint')}
          </Text>

          {vpnAvailable && onOpenWireGuardApp && (
            <TouchableOpacity
              onPress={onOpenWireGuardApp}
              activeOpacity={0.75}
              style={{
                marginTop: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 9,
              }}
            >
              <ExternalLink size={14} color={colors.tag} />
              <Text
                style={{
                  color: colors.foreground,
                  fontSize: 12,
                  fontWeight: '600',
                }}
              >
                {t('settings.wgOpenApp')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 6. Appearance / 14 IT Themes */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Moon size={16} color={colors.primary} />
            <Text
              style={{ color: colors.foreground }}
              className="text-sm font-bold"
            >
              {t('settings.appearanceTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mb-3 leading-5"
          >
            {t('settings.appearanceDesc')}
          </Text>

          <Text
            style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
            className="text-[10px] font-bold uppercase mb-2"
          >
            {t('settings.groupStandard')}
          </Text>
          {standardThemes.map((option, idx) =>
            renderThemeOption(option, idx, standardThemes.length)
          )}

          <View
            style={{ backgroundColor: colors.border }}
            className="h-[1px] w-full my-3.5 opacity-60"
          />

          <View style={{ gap: 6 }} className="flex-row items-center mb-2">
            <Terminal size={12} color={colors.primary} />
            <Text
              style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
              className="text-[10px] font-bold uppercase"
            >
              {t('settings.groupOps')}
            </Text>
          </View>
          {opsThemes.map((option, idx) =>
            renderThemeOption(option, idx, opsThemes.length)
          )}

          <View
            style={{ backgroundColor: colors.border }}
            className="h-[1px] w-full my-3.5 opacity-60"
          />

          <View style={{ gap: 6 }} className="flex-row items-center mb-2">
            <Cpu size={12} color={colors.primary} />
            <Text
              style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
              className="text-[10px] font-bold uppercase"
            >
              {t('settings.groupRetro')}
            </Text>
          </View>
          {retroThemes.map((option, idx) =>
            renderThemeOption(option, idx, retroThemes.length)
          )}
        </View>

        {/* 7. About / Zero Trackers Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.borderSoft,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 18),
          }}
          className="p-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Info size={15} color={colors.primary} />
            <Text
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-sm font-bold"
            >
              {t('settings.aboutTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.primary, fontFamily: monoFont }}
            className="text-xs font-semibold mb-1.5"
          >
            {t('settings.aboutVersion')}
          </Text>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs leading-5"
          >
            {t('settings.aboutPrivacy')}
            {'\n'}
            {t('settings.aboutStack')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
