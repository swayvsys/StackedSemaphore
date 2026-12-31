import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  Clock,
  Timer,
  AlertCircle,
  RefreshCw,
  Inbox,
  ChevronRight,
  Radio,
  FolderGit2,
  MessageSquare,
  Target,
  CloudOff,
  RotateCcw,
} from 'lucide-react-native';
import StatusBadge from '../components/StatusBadge';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { formatRelativeTime, formatDuration } from '../utils/formatDate';
import {
  filterTasks,
  countTasksByFilter,
  resolveTemplateName,
  isTaskActive,
} from '../utils/taskHelpers';

const FILTER_OPTIONS = [
  { id: 'all', labelKey: 'dashboard.filterAll' },
  { id: 'running', labelKey: 'dashboard.filterRunning' },
  { id: 'error', labelKey: 'dashboard.filterFailed' },
];

export default function DashboardScreen({
  activeProject = null,
  tasks = [],
  templatesById = {},
  isLoading = false,
  isRefreshing = false,
  isOffline = false,
  error = null,
  autoRefreshActive = false,
  onRefresh,
  onSelectTask,
  onRerunTask,
  onOpenProjectSwitcher,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
  const { t, language } = useI18n();
  const [filterKey, setFilterKey] = useState('all');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick runtime display every second only while any task is actively running
  useEffect(() => {
    if (!autoRefreshActive) return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [autoRefreshActive]);

  const counts = useMemo(() => countTasksByFilter(tasks), [tasks]);
  const filteredTasks = useMemo(
    () => filterTasks(tasks, filterKey),
    [tasks, filterKey]
  );

  const renderTaskCard = ({ item }) => {
    const tplName = resolveTemplateName(item, templatesById);
    const active = isTaskActive(item.status);
    const createdAt = item.created || item.start;
    const runtime = formatDuration(item.start || item.created, active ? null : item.end, nowMs);
    const relTime = formatRelativeTime(createdAt, language);

    return (
      <TouchableOpacity
        onPress={() => onSelectTask?.(item)}
        activeOpacity={0.78}
        style={{
          backgroundColor: colors.card,
          borderColor: active ? colors.warningBorder : colors.border,
          borderWidth: 1,
          borderRadius: Math.min(cardRadius, 18),
          padding: 14,
          marginBottom: 10,
        }}
      >
        {/* Top Row: Template Name + Status Badge */}
        <View className="flex-row items-start justify-between mb-2">
          <View className="flex-1 pr-3">
            <Text
              numberOfLines={2}
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-sm font-bold leading-5"
            >
              {tplName}
            </Text>
            <Text
              style={{
                color: colors.mutedForeground,
                fontFamily: monoFont,
                fontSize: 11,
              }}
              className="mt-0.5"
            >
              #{item.id}
            </Text>
          </View>
          <StatusBadge status={item.status} compact />
        </View>

        {/* Optional Limit / Message metadata */}
        {(item.limit || item.message) ? (
          <View style={{ gap: 6, marginBottom: 10 }}>
            {item.limit ? (
              <View style={{ gap: 5 }} className="flex-row items-center">
                <Target size={12} color={colors.tag} />
                <Text
                  numberOfLines={1}
                  style={{ color: colors.tag, fontFamily: monoFont }}
                  className="text-[11px] flex-1"
                >
                  {t('dashboard.limitLabel', { value: item.limit })}
                </Text>
              </View>
            ) : null}
            {item.message ? (
              <View style={{ gap: 5 }} className="flex-row items-center">
                <MessageSquare size={12} color={colors.mutedForeground} />
                <Text
                  numberOfLines={1}
                  style={{ color: colors.foregroundSecondary }}
                  className="text-[11px] flex-1"
                >
                  {item.message}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Footer Row: Relative Time, Runtime, Chevron */}
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
            paddingTop: 9,
          }}
          className="flex-row items-center justify-between"
        >
          <View style={{ gap: 14 }} className="flex-row items-center flex-1">
            <View style={{ gap: 5 }} className="flex-row items-center">
              <Clock size={12} color={colors.mutedForeground} />
              <Text
                style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                className="text-[11px]"
              >
                {relTime || '—'}
              </Text>
            </View>
            <View style={{ gap: 5 }} className="flex-row items-center">
              <Timer
                size={12}
                color={active ? colors.warning : colors.mutedForeground}
              />
              <Text
                style={{
                  color: active ? colors.warning : colors.mutedForeground,
                  fontFamily: monoFont,
                  fontWeight: active ? '700' : '400',
                }}
                className="text-[11px]"
              >
                {runtime}
              </Text>
            </View>
          </View>
          <View style={{ gap: 10 }} className="flex-row items-center">
            {!active && onRerunTask && (
              <TouchableOpacity
                onPress={() => onRerunTask(item)}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={{
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                  borderWidth: 1,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  gap: 4,
                }}
                className="flex-row items-center"
              >
                <RotateCcw size={11} color={colors.primary} />
                <Text
                  style={{
                    color: colors.primary,
                    fontFamily: monoFont,
                    fontSize: 10.5,
                    fontWeight: '700',
                  }}
                >
                  {t('dashboard.rerunButton')}
                </Text>
              </TouchableOpacity>
            )}
            <ChevronRight size={16} color={colors.subtleForeground} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (!activeProject) {
    return (
      <View
        style={{ flex: 1, backgroundColor: colors.background }}
        className="items-center justify-center px-8"
      >
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 18,
          }}
          className="w-16 h-16 items-center justify-center mb-4"
        >
          <FolderGit2 size={28} color={colors.primary} />
        </View>
        <Text
          style={{ color: colors.foreground, fontFamily: monoFont }}
          className="text-base font-bold text-center mb-1.5"
        >
          {t('dashboard.noProjectTitle')}
        </Text>
        <Text
          style={{ color: colors.mutedForeground }}
          className="text-xs text-center leading-5 mb-5"
        >
          {t('dashboard.noProjectBody')}
        </Text>
        {onOpenProjectSwitcher && (
          <TouchableOpacity
            onPress={onOpenProjectSwitcher}
            activeOpacity={0.85}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 999,
              paddingHorizontal: 18,
              paddingVertical: 10,
            }}
          >
            <Text
              style={{ color: colors.primaryForeground, fontFamily: monoFont }}
              className="text-xs font-bold"
            >
              {t('header.selectProject')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Top Section: Title + Live Badge + Filter Chips */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
        }}
      >
        <View className="flex-row items-center justify-between mb-2.5">
          <Text
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-base font-bold"
          >
            {isTerminal ? `> ${t('dashboard.title')}` : t('dashboard.title')}
          </Text>

          {autoRefreshActive && (
            <View
              style={{
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 9,
                paddingVertical: 3,
                gap: 5,
              }}
              className="flex-row items-center"
            >
              <Radio size={11} color={colors.warning} />
              <Text
                style={{
                  color: colors.warning,
                  fontFamily: monoFont,
                  fontSize: 10,
                  fontWeight: '700',
                }}
              >
                {t('dashboard.autoRefreshActive')}
              </Text>
            </View>
          )}
        </View>

        {/* Filter Chips */}
        <View style={{ gap: 8 }} className="flex-row items-center flex-wrap">
          {FILTER_OPTIONS.map((option) => {
            const active = filterKey === option.id;
            const count = counts[option.id] ?? 0;
            const accentColor =
              option.id === 'running'
                ? colors.warning
                : option.id === 'error'
                ? colors.destructive
                : colors.primary;

            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => setFilterKey(option.id)}
                activeOpacity={0.75}
                style={{
                  backgroundColor: active ? colors.primarySoftStrong : colors.card,
                  borderColor: active ? accentColor : colors.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  gap: 6,
                }}
                className="flex-row items-center"
              >
                <Text
                  style={{
                    color: active ? accentColor : colors.foregroundSecondary,
                    fontFamily: monoFont,
                    fontSize: 12,
                    fontWeight: active ? '700' : '500',
                  }}
                >
                  {t(option.labelKey)}
                </Text>
                <View
                  style={{
                    backgroundColor: active ? colors.background : colors.muted,
                    borderRadius: 999,
                    paddingHorizontal: 6,
                    paddingVertical: 1,
                  }}
                >
                  <Text
                    style={{
                      color: active ? accentColor : colors.mutedForeground,
                      fontFamily: monoFont,
                      fontSize: 10,
                      fontWeight: '700',
                    }}
                  >
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Offline Banner */}
        {isOffline && (
          <View
            style={{
              backgroundColor: colors.warningSoft,
              borderColor: colors.warningBorder,
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              marginTop: 10,
              gap: 8,
            }}
            className="flex-row items-center"
          >
            <CloudOff size={14} color={colors.warning} />
            <Text
              style={{ color: colors.foregroundSecondary }}
              className="flex-1 text-[11px] leading-4"
            >
              {t('dashboard.offlineBanner')}
            </Text>
          </View>
        )}
      </View>

      {/* Main Content */}
      {isLoading && tasks.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text
            style={{ color: colors.mutedForeground, fontFamily: monoFont }}
            className="text-xs mt-3"
          >
            {t('common.loading')}
          </Text>
        </View>
      ) : error && tasks.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <View
            style={{
              backgroundColor: 'rgba(229, 84, 84, 0.14)',
              borderColor: 'rgba(229, 84, 84, 0.42)',
              borderWidth: 1,
              borderRadius: 18,
            }}
            className="w-16 h-16 items-center justify-center mb-4"
          >
            <AlertCircle size={28} color={colors.destructive} />
          </View>
          <Text
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-base font-bold text-center mb-1.5"
          >
            {t('dashboard.errorTitle')}
          </Text>
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-xs text-center leading-5 mb-5"
          >
            {error}
          </Text>
          <TouchableOpacity
            onPress={onRefresh}
            activeOpacity={0.8}
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 10,
              gap: 6,
            }}
            className="flex-row items-center"
          >
            <RefreshCw size={14} color={colors.foreground} />
            <Text
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-xs font-semibold"
            >
              {t('common.retry')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredTasks}
          keyExtractor={(item, idx) =>
            item?.id !== undefined ? String(item.id) : `task-${idx}`
          }
          renderItem={renderTaskCard}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 28,
            flexGrow: filteredTasks.length === 0 ? 1 : undefined,
          }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
              progressBackgroundColor={colors.card}
            />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-6 py-12">
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 18,
                }}
                className="w-14 h-14 items-center justify-center mb-3"
              >
                <Inbox size={24} color={colors.subtleForeground} />
              </View>
              <Text
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="text-sm font-bold text-center mb-1"
              >
                {tasks.length === 0
                  ? t('dashboard.emptyTitle')
                  : t('dashboard.emptyFilteredTitle')}
              </Text>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs text-center leading-5 max-w-[260px]"
              >
                {tasks.length === 0
                  ? t('dashboard.emptyBody')
                  : t('dashboard.emptyFilteredBody')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
