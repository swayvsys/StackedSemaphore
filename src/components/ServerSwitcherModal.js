import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Pressable,
} from 'react-native';
import { Server, Check, X, Plus, Shield } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function ServerSwitcherModal({
  visible,
  profiles = [],
  activeProfileId = '',
  onSelectProfile,
  onAddServer,
  onClose,
}) {
  const { colors, monoFont, cardRadius } = useTheme();
  const { t } = useI18n();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          justifyContent: 'center',
          paddingHorizontal: 20,
        }}
      >
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: colors.popover,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: Math.min(cardRadius + 4, 24),
            maxHeight: '75%',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <View
            style={{
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              paddingHorizontal: 18,
              paddingVertical: 14,
            }}
            className="flex-row items-center justify-between"
          >
            <View className="flex-1 pr-3">
              <Text
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="text-base font-bold"
              >
                {t('servers.title')}
              </Text>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs mt-0.5"
              >
                {t('servers.subtitle')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="items-center justify-center"
            >
              <X size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 14 }}>
            {profiles.map((profile, idx) => {
              const isSelected = String(profile.id) === String(activeProfileId);
              return (
                <TouchableOpacity
                  key={String(profile.id)}
                  onPress={() => {
                    onSelectProfile?.(profile);
                    onClose?.();
                  }}
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: isSelected
                      ? colors.primarySoft
                      : colors.card,
                    borderColor: isSelected ? colors.primary : colors.border,
                    borderWidth: 1,
                    borderRadius: Math.min(cardRadius, 14),
                    marginBottom: idx < profiles.length - 1 ? 8 : 12,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                  }}
                  className="flex-row items-center justify-between"
                >
                  <View className="flex-row items-center flex-1 pr-3">
                    <Server
                      size={17}
                      color={isSelected ? colors.primary : colors.mutedForeground}
                    />
                    <View className="ml-3 flex-1">
                      <Text
                        numberOfLines={1}
                        style={{
                          color: isSelected
                            ? colors.foreground
                            : colors.foregroundSecondary,
                          fontFamily: monoFont,
                        }}
                        className="text-sm font-bold"
                      >
                        {profile.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: colors.mutedForeground,
                          fontFamily: monoFont,
                          fontSize: 11,
                        }}
                        className="mt-0.5"
                      >
                        {profile.serverUrl}
                      </Text>
                      {profile.wireGuardTunnelName ? (
                        <View
                          style={{ gap: 4, marginTop: 4 }}
                          className="flex-row items-center"
                        >
                          <Shield size={10} color={colors.tag} />
                          <Text
                            style={{
                              color: colors.tag,
                              fontFamily: monoFont,
                              fontSize: 10,
                            }}
                          >
                            {profile.wireGuardTunnelName}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {isSelected && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              onPress={() => {
                onClose?.();
                onAddServer?.();
              }}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.primaryBorder,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 11,
                gap: 6,
              }}
              className="flex-row items-center justify-center"
            >
              <Plus size={16} color={colors.primary} />
              <Text
                style={{
                  color: colors.primary,
                  fontFamily: monoFont,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {t('servers.addServer')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
