import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import {
  CheckCircle2,
  XCircle,
  Square,
  Clock,
  HelpCircle,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { normalizeTaskStatus } from '../utils/taskHelpers';

export default function StatusBadge({ status, compact = false }) {
  const { colors, monoFont } = useTheme();
  const { t } = useI18n();
  const normalized = normalizeTaskStatus(status);

  let bg = colors.secondary;
  let border = colors.border;
  let fg = colors.mutedForeground;
  let label = t(`status.${normalized}`);
  let icon = <HelpCircle size={compact ? 11 : 12} color={fg} />;

  if (label === `status.${normalized}`) {
    label = normalized || t('status.unknown');
  }

  switch (normalized) {
    case 'running':
    case 'starting':
    case 'stopping':
      bg = colors.warningSoft;
      border = colors.warningBorder;
      fg = colors.warning;
      icon = (
        <ActivityIndicator
          size={compact ? 10 : 12}
          color={fg}
          style={{ transform: [{ scale: compact ? 0.72 : 0.78 }] }}
        />
      );
      break;
    case 'waiting':
    case 'confirmed':
      bg = colors.primarySoft;
      border = colors.primaryBorder;
      fg = colors.primary;
      icon = <Clock size={compact ? 11 : 12} color={fg} />;
      break;
    case 'success':
      bg = colors.successSoft;
      border = colors.successBorder;
      fg = colors.success;
      icon = <CheckCircle2 size={compact ? 11 : 12} color={fg} />;
      break;
    case 'error':
    case 'rejected':
      bg = 'rgba(229, 84, 84, 0.14)';
      border = 'rgba(229, 84, 84, 0.42)';
      fg = colors.destructive;
      icon = <XCircle size={compact ? 11 : 12} color={fg} />;
      break;
    case 'stopped':
      bg = colors.muted;
      border = colors.border;
      fg = colors.mutedForeground;
      icon = <Square size={compact ? 10 : 11} color={fg} />;
      break;
    default:
      break;
  }

  return (
    <View
      style={{
        backgroundColor: bg,
        borderColor: border,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: compact ? 8 : 10,
        paddingVertical: compact ? 3 : 4,
        gap: 5,
      }}
      className="flex-row items-center self-start"
    >
      {icon}
      <Text
        style={{
          color: fg,
          fontFamily: monoFont,
          fontSize: compact ? 10 : 11,
          fontWeight: '700',
          textTransform: 'lowercase',
        }}
      >
        {label}
      </Text>
    </View>
  );
}
