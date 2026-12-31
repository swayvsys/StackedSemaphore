import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Pressable,
} from 'react-native';
import { FolderGit2, Check, X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function ProjectSwitcherModal({
  visible,
  projects = [],
  activeProjectId = '',
  onSelectProject,
  onClose,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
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
            maxHeight: '70%',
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
                {t('projects.title')}
              </Text>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs mt-0.5"
              >
                {t('projects.subtitle')}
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

          {/* List */}
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            {projects.length === 0 ? (
              <View className="py-8 items-center">
                <Text
                  style={{ color: colors.mutedForeground }}
                  className="text-xs text-center"
                >
                  {t('projects.empty')}
                </Text>
              </View>
            ) : (
              projects.map((project, idx) => {
                const isSelected = String(project.id) === String(activeProjectId);
                return (
                  <TouchableOpacity
                    key={String(project.id)}
                    onPress={() => {
                      onSelectProject?.(project);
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
                      marginBottom: idx < projects.length - 1 ? 8 : 0,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                    }}
                    className="flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center flex-1 pr-3">
                      <FolderGit2
                        size={17}
                        color={
                          isSelected ? colors.primary : colors.mutedForeground
                        }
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
                          className="text-sm font-semibold"
                        >
                          {project.name}
                        </Text>
                        <Text
                          style={{
                            color: colors.mutedForeground,
                            fontFamily: monoFont,
                            fontSize: isTerminal ? 10 : 11,
                          }}
                          className="mt-0.5"
                        >
                          {t('projects.idLabel', { id: project.id })}
                        </Text>
                      </View>
                    </View>
                    {isSelected && <Check size={18} color={colors.primary} />}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
