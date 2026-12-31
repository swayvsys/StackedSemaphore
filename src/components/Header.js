import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import {
  RefreshCw,
  Shield,
  ShieldCheck,
  ChevronDown,
  Terminal,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function Header({
  activeProject = null,
  projectCount = 0,
  onOpenProjectSwitcher,
  serverLabel = '',
  serverVersion = '',
  serverProfileCount = 0,
  onOpenServerSwitcher,
  isOffline = false,
  isLoading = false,
  onRefresh,
  showVpnButton = false,
  vpnActive = false,
  vpnToggling = false,
  vpnTunnelName = '',
  onToggleVpn,
  onLongPressVpn,
  runningCount = 0,
}) {
  const { colors, isTerminal, monoFont, terminal } = useTheme();
  const { t } = useI18n();

  const projectTitle =
    activeProject?.name ||
    (projectCount > 0 ? t('header.selectProject') : t('header.noProjects'));

  const versionText = serverVersion
    ? `v${String(serverVersion).replace(/^v/i, '')}`
    : '';
  const okStatus = terminal?.okStatus || 'OK';
  const statusCode = isOffline ? 'OFFLINE' : okStatus;
  const canSwitchServer = serverProfileCount > 1 && Boolean(onOpenServerSwitcher);

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSubtle,
      }}
      className="flex-row items-center justify-between px-4 py-3"
    >
      {/* Left: Brand / Terminal badge */}
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: isTerminal ? 8 : 12,
          backgroundColor: colors.primarySoft,
          borderColor: colors.primaryBorder,
          borderWidth: 1,
        }}
        className="items-center justify-center"
      >
        <Terminal size={17} color={colors.primary} />
      </View>

      {/* Center: Project Switcher + Server Status (subtitle tappable when multi-server) */}
      <View style={{ flex: 1, paddingHorizontal: 10 }} className="items-center justify-center">
        <TouchableOpacity
          disabled={projectCount === 0 || !onOpenProjectSwitcher}
          onPress={onOpenProjectSwitcher}
          activeOpacity={0.75}
          style={{ gap: 5 }}
          className="flex-row items-center justify-center"
        >
          <Text
            numberOfLines={1}
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-sm font-bold text-center"
          >
            {isTerminal && terminal && (
              <Text style={{ color: colors.primary }}>{terminal.cardPrefix}</Text>
            )}
            {projectTitle}
          </Text>
          {projectCount > 0 && (
            <ChevronDown size={14} color={colors.mutedForeground} />
          )}
          <View
            style={{
              backgroundColor: isOffline ? colors.warning : colors.success,
            }}
            className="w-2 h-2 rounded-full"
          />
        </TouchableOpacity>

        <TouchableOpacity
          disabled={!canSwitchServer}
          onPress={onOpenServerSwitcher}
          activeOpacity={0.7}
          style={{ gap: 3, marginTop: 1 }}
          className="flex-row items-center justify-center"
        >
          <Text
            numberOfLines={1}
            style={{
              color: canSwitchServer ? colors.tag : colors.mutedForeground,
              fontFamily: monoFont,
              fontSize: isTerminal ? 10 : 11,
            }}
            className="text-center"
          >
            {isTerminal && terminal
              ? `[${terminal.sysTag}] ${serverLabel || 'semaphore'}${versionText ? ` ${versionText}` : ''} // ${statusCode}`
              : `${serverLabel || 'Semaphore'}${versionText ? ` · ${versionText}` : ''}${runningCount > 0 ? ` · ${t('header.runningCount', { count: runningCount })}` : ''}`}
          </Text>
          {canSwitchServer && (
            <ChevronDown size={10} color={colors.tag} />
          )}
        </TouchableOpacity>
      </View>

      {/* Right: Optional 1-Tap WireGuard Toggle + Refresh Button */}
      <View className="flex-row items-center justify-end">
        {showVpnButton && (
          <TouchableOpacity
            onPress={onToggleVpn}
            onLongPress={onLongPressVpn}
            disabled={vpnToggling}
            activeOpacity={0.75}
            accessibilityLabel={
              vpnActive
                ? t('header.vpnActiveLabel', {
                    tunnel: vpnTunnelName || t('header.tunnelFallback'),
                  })
                : t('header.vpnInactiveLabel', {
                    tunnel: vpnTunnelName || t('header.tunnelFallback'),
                  })
            }
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: vpnActive ? colors.successSoft : colors.card,
              borderColor: vpnActive ? colors.successBorder : colors.border,
              borderWidth: 1,
              marginRight: 8,
            }}
            className="items-center justify-center"
          >
            {vpnToggling ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : vpnActive ? (
              <ShieldCheck size={15} color={colors.success} />
            ) : (
              <Shield size={15} color={colors.mutedForeground} />
            )}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={onRefresh}
          disabled={isLoading}
          activeOpacity={0.7}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="items-center justify-center"
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <RefreshCw size={14} color={colors.foreground} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}
