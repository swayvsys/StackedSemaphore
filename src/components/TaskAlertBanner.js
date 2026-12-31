import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CheckCircle2, XCircle, Square, X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { normalizeTaskStatus } from '../utils/taskHelpers';

export default function TaskAlertBanner({ alert, onViewLog, onDismiss }) {
  const { colors, monoFont, cardRadius } = useTheme();
  const { t } = useI18n();

  if (!alert) return null;

  const status = normalizeTaskStatus(alert.status);
  const isSuccess = status === 'success';
  const isError = status === 'error' || status === 'rejected';

  const accent = isSuccess
    ? colors.success
    : isError
    ? colors.destructive
    : colors.mutedForeground;
  const bg = isSuccess
    ? colors.successSoft
    : isError
    ? 'rgba(229, 84, 84, 0.16)'
    : colors.card;
  const border = isSuccess
    ? colors.successBorder
    : isError
    ? 'rgba(229, 84, 84, 0.45)'
    : colors.border;

  const headline = isSuccess
    ? t('toast.taskSuccess')
    : isError
    ? t('toast.taskFailed')
    : t('toast.taskStopped');

  const IconComp = isSuccess ? CheckCircle2 : isError ? XCircle : Square;

  return (
    <View
      style={{
        position: 'absolute',
        left: 14,
        right: 14,
        bottom: 84,
        zIndex: 200,
        backgroundColor: colors.popover,
        borderColor: border,
        borderWidth: 1,
        borderRadius: Math.min(cardRadius, 16),
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          backgroundColor: bg,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 10,
        }}
        className="flex-row items-center"
      >
        <IconComp size={18} color={accent} />
        <View className="flex-1">
          <Text
            style={{ color: accent, fontFamily: monoFont }}
            className="text-xs font-bold"
          >
            {headline}
          </Text>
          <Text
            numberOfLines={1}
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-[11px] mt-0.5"
          >
            {alert.templateName} · #{alert.taskId}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => onViewLog?.(alert.task)}
          activeOpacity={0.8}
          style={{
            backgroundColor: colors.background,
            borderColor: border,
            borderWidth: 1,
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 5,
          }}
        >
          <Text
            style={{ color: accent, fontFamily: monoFont, fontSize: 10.5, fontWeight: '700' }}
          >
            {t('toast.viewLog')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onDismiss}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <X size={15} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}
