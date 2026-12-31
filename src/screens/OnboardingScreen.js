import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import {
  Key,
  Globe,
  Eye,
  EyeOff,
  AlertCircle,
  Shield,
  ShieldCheck,
  ArrowRight,
  Terminal,
  ChevronDown,
  ChevronUp,
  Tag,
} from 'lucide-react-native';
import { testConnection } from '../services/semaphoreApi';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function OnboardingScreen({
  initialServerLabel = '',
  initialServerUrl = '',
  initialToken = '',
  initialWireGuardEnabled = false,
  initialWireGuardTunnelName = '',
  vpnAvailable = false,
  vpnActive = false,
  vpnToggling = false,
  onToggleVpn,
  onConnectSuccess,
  onCancelEdit = null,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
  const { t, language, setLanguage, languages } = useI18n();

  const [serverLabel, setServerLabel] = useState(initialServerLabel || '');
  const [serverUrl, setServerUrl] = useState(initialServerUrl || '');
  const [apiToken, setApiToken] = useState(initialToken || '');
  const [showToken, setShowToken] = useState(false);
  const [wgExpanded, setWgExpanded] = useState(Boolean(initialWireGuardEnabled));
  const [wgEnabled, setWgEnabled] = useState(Boolean(initialWireGuardEnabled));
  const [wgTunnelName, setWgTunnelName] = useState(initialWireGuardTunnelName || '');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleConnect = async () => {
    setErrorMessage(null);

    if (!serverUrl.trim()) {
      setErrorMessage(t('onboarding.missingUrl'));
      return;
    }
    if (!apiToken.trim()) {
      setErrorMessage(t('onboarding.missingToken'));
      return;
    }

    setIsLoading(true);
    try {
      const res = await testConnection({
        serverUrl: serverUrl.trim(),
        apiToken: apiToken.trim(),
      });

      if (!res.ok) {
        setErrorMessage(
          res.code === 'UNAUTHORIZED'
            ? t('onboarding.authFailed')
            : res.error || t('onboarding.connectFailed')
        );
        return;
      }

      await onConnectSuccess({
        label: serverLabel.trim(),
        serverUrl: serverUrl.trim(),
        apiToken: apiToken.trim(),
        projects: res.projects,
        serverVersion: res.serverVersion || '',
        wireGuardEnabled: wgEnabled,
        wireGuardTunnelName: wgTunnelName.trim(),
      });
    } catch (err) {
      setErrorMessage(err?.message || t('onboarding.connectFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        className="px-6 py-8"
        keyboardShouldPersistTaps="handled"
      >
        {/* Top bar: optional Back/Cancel + EN / DE switcher */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: onCancelEdit ? 'space-between' : 'flex-end',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          {onCancelEdit ? (
            <TouchableOpacity
              onPress={onCancelEdit}
              activeOpacity={0.75}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
              }}
            >
              <Text
                style={{
                  color: colors.foregroundSecondary,
                  fontSize: 11,
                  fontWeight: '600',
                  fontFamily: monoFont,
                }}
              >
                {t('common.cancel')}
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {languages.map((lang) => {
              const active = language === lang.id;
              return (
                <TouchableOpacity
                  key={lang.id}
                  onPress={() => setLanguage(lang.id)}
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: active ? colors.primarySoft : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    style={{
                      color: active ? colors.primary : colors.mutedForeground,
                      fontSize: 11,
                      fontWeight: '700',
                      fontFamily: monoFont,
                    }}
                  >
                    {lang.id.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Hero */}
        <View className="items-center mb-7">
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.primaryBorder,
              borderWidth: 1,
              borderRadius: isTerminal ? 14 : 24,
            }}
            className="w-20 h-20 items-center justify-center mb-4"
          >
            <Terminal size={36} color={colors.primary} />
          </View>
          <Text
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-2xl font-extrabold tracking-tight text-center"
          >
            {t('onboarding.title')}
          </Text>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs mt-1.5 text-center max-w-[290px] leading-4"
          >
            {t('onboarding.subtitle')}
          </Text>
        </View>

        {/* Connection Form Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius, 20),
          }}
          className="p-5 mb-4"
        >
          {/* Server Label (optional) */}
          <View className="mb-4">
            <Text
              style={{ color: colors.foreground }}
              className="text-xs font-bold uppercase tracking-wider mb-2"
            >
              {t('onboarding.serverLabel')}
            </Text>
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.inputBorder,
                borderWidth: 1,
                borderRadius: 12,
              }}
              className="flex-row items-center px-3.5 py-3"
            >
              <Tag size={17} color={colors.subtleForeground} />
              <TextInput
                value={serverLabel}
                onChangeText={setServerLabel}
                placeholder={t('onboarding.serverLabelPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                autoCorrect={false}
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="flex-1 ml-2.5 text-sm p-0"
              />
            </View>
          </View>

          {/* Server URL */}
          <View className="mb-4">
            <Text
              style={{ color: colors.foreground }}
              className="text-xs font-bold uppercase tracking-wider mb-2"
            >
              {t('onboarding.serverUrl')}
            </Text>
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.inputBorder,
                borderWidth: 1,
                borderRadius: 12,
              }}
              className="flex-row items-center px-3.5 py-3"
            >
              <Globe size={18} color={colors.subtleForeground} />
              <TextInput
                value={serverUrl}
                onChangeText={(text) => {
                  setServerUrl(text);
                  setErrorMessage(null);
                }}
                placeholder={t('onboarding.serverUrlPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="flex-1 ml-2.5 text-sm p-0"
              />
            </View>
            <Text
              style={{ color: colors.mutedForeground }}
              className="text-[11px] mt-1.5 ml-1"
            >
              {t('onboarding.serverUrlHint')}
            </Text>
          </View>

          {/* API Token */}
          <View className="mb-4">
            <Text
              style={{ color: colors.foreground }}
              className="text-xs font-bold uppercase tracking-wider mb-2"
            >
              {t('onboarding.token')}
            </Text>
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.inputBorder,
                borderWidth: 1,
                borderRadius: 12,
              }}
              className="flex-row items-center px-3.5 py-3"
            >
              <Key size={18} color={colors.subtleForeground} />
              <TextInput
                value={apiToken}
                onChangeText={(text) => {
                  setApiToken(text);
                  setErrorMessage(null);
                }}
                placeholder={t('onboarding.tokenPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                secureTextEntry={!showToken}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="flex-1 ml-2.5 text-sm p-0"
              />
              <TouchableOpacity
                onPress={() => setShowToken(!showToken)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {showToken ? (
                  <EyeOff size={18} color={colors.mutedForeground} />
                ) : (
                  <Eye size={18} color={colors.mutedForeground} />
                )}
              </TouchableOpacity>
            </View>
            <Text
              style={{ color: colors.mutedForeground }}
              className="text-[11px] mt-1.5 ml-1"
            >
              {t('onboarding.tokenHint')}
            </Text>
          </View>

          {/* Collapsible Optional WireGuard Section */}
          <View
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 12,
              marginBottom: 16,
              overflow: 'hidden',
            }}
          >
            <TouchableOpacity
              onPress={() => setWgExpanded((prev) => !prev)}
              activeOpacity={0.75}
              className="flex-row items-center justify-between px-3.5 py-3"
            >
              <View style={{ gap: 8 }} className="flex-row items-center flex-1">
                {vpnActive ? (
                  <ShieldCheck size={16} color={colors.success} />
                ) : (
                  <Shield size={16} color={colors.primary} />
                )}
                <Text
                  style={{ color: colors.foreground, fontFamily: monoFont }}
                  className="text-xs font-semibold"
                >
                  {t('onboarding.wgSectionTitle')}
                </Text>
              </View>
              {wgExpanded ? (
                <ChevronUp size={16} color={colors.mutedForeground} />
              ) : (
                <ChevronDown size={16} color={colors.mutedForeground} />
              )}
            </TouchableOpacity>

            {wgExpanded && (
              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: colors.borderSubtle,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  gap: 10,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <Text
                    style={{ color: colors.foregroundSecondary }}
                    className="text-xs flex-1 pr-2"
                  >
                    {t('onboarding.wgEnableLabel')}
                  </Text>
                  <Switch
                    value={wgEnabled}
                    onValueChange={setWgEnabled}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={
                      wgEnabled ? colors.foreground : colors.mutedForeground
                    }
                  />
                </View>

                <View>
                  <Text
                    style={{ color: colors.mutedForeground }}
                    className="text-[11px] font-semibold mb-1"
                  >
                    {t('onboarding.wgTunnelLabel')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={wgTunnelName}
                      onChangeText={setWgTunnelName}
                      placeholder={t('onboarding.wgTunnelPlaceholder')}
                      placeholderTextColor={colors.subtleForeground}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{
                        flex: 1,
                        backgroundColor: colors.card,
                        borderColor: colors.inputBorder,
                        borderWidth: 1,
                        borderRadius: 10,
                        color: colors.foreground,
                        fontFamily: monoFont,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        fontSize: 12,
                      }}
                    />
                    {onToggleVpn && (
                      <TouchableOpacity
                        onPress={() => onToggleVpn(wgTunnelName.trim())}
                        disabled={vpnToggling}
                        activeOpacity={0.75}
                        style={{
                          backgroundColor: vpnActive
                            ? colors.successSoft
                            : colors.primarySoft,
                          borderColor: vpnActive
                            ? colors.successBorder
                            : colors.primaryBorder,
                          borderWidth: 1,
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          justifyContent: 'center',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          opacity: vpnAvailable ? 1 : 0.7,
                        }}
                      >
                        {vpnToggling ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.primary}
                          />
                        ) : (
                          <>
                            {vpnActive ? (
                              <ShieldCheck size={14} color={colors.success} />
                            ) : (
                              <Shield size={14} color={colors.primary} />
                            )}
                            <Text
                              style={{
                                color: vpnActive
                                  ? colors.success
                                  : colors.primary,
                                fontFamily: monoFont,
                                fontSize: 11,
                                fontWeight: '700',
                              }}
                            >
                              {vpnActive
                                ? t('onboarding.wgDisconnectNow')
                                : t('onboarding.wgConnectNow')}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* Error Banner */}
          {errorMessage ? (
            <View
              style={{
                backgroundColor: 'rgba(229, 84, 84, 0.14)',
                borderColor: 'rgba(229, 84, 84, 0.42)',
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                gap: 8,
              }}
              className="mb-4 flex-row items-start"
            >
              <AlertCircle size={17} color={colors.destructive} />
              <Text
                style={{ color: colors.destructive }}
                className="flex-1 text-xs leading-4"
              >
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {/* Submit */}
          <TouchableOpacity
            onPress={handleConnect}
            disabled={isLoading}
            activeOpacity={0.85}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 14,
              gap: 8,
            }}
            className="py-3.5 px-4 items-center justify-center flex-row"
          >
            {isLoading ? (
              <>
                <ActivityIndicator
                  size="small"
                  color={colors.primaryForeground}
                />
                <Text
                  style={{ color: colors.primaryForeground, fontFamily: monoFont }}
                  className="text-sm font-bold"
                >
                  {t('onboarding.testing')}
                </Text>
              </>
            ) : (
              <>
                <Text
                  style={{ color: colors.primaryForeground, fontFamily: monoFont }}
                  className="text-sm font-bold"
                >
                  {t('onboarding.connect')}
                </Text>
                <ArrowRight size={16} color={colors.primaryForeground} />
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* How-To Box */}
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
            <Shield size={15} color={colors.primary} />
            <Text
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-xs font-semibold"
            >
              {t('onboarding.howToTitle')}
            </Text>
          </View>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs leading-5"
          >
            {t('onboarding.howToStep1')}
            {'\n'}
            {t('onboarding.howToStep2')}
            {'\n'}
            {t('onboarding.howToStep3')}
            {'\n'}
            {t('onboarding.howToStep4')}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
