import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  Search,
  Play,
  FileCode2,
  AlertCircle,
  RefreshCw,
  FolderGit2,
  X,
  Clock,
  Pin,
} from 'lucide-react-native';
import StatusBadge from '../components/StatusBadge';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { formatRelativeTime } from '../utils/formatDate';

export default function TemplatesScreen({
  activeProject = null,
  templates = [],
  views = [],
  pinnedTemplateIds = [],
  latestTaskByTemplate = {},
  isLoading = false,
  isRefreshing = false,
  error = null,
  onRefresh,
  onPressRun,
  onSelectTemplate,
  onTogglePin,
  onOpenProjectSwitcher,
}) {
  const { colors, isTerminal, monoFont, cardRadius, terminal } = useTheme();
  const { t, language } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedViewId, setSelectedViewId] = useState('all');

  const pinnedSet = useMemo(
    () => new Set((Array.isArray(pinnedTemplateIds) ? pinnedTemplateIds : []).map(String)),
    [pinnedTemplateIds]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = templates.filter((tpl) => {
      if (selectedViewId === 'pinned') {
        if (!pinnedSet.has(String(tpl?.id))) return false;
      } else if (selectedViewId !== 'all' && String(tpl?.view_id) !== String(selectedViewId)) {
        return false;
      }
      if (!q) return true;
      const name = String(tpl?.name || '').toLowerCase();
      const playbook = String(tpl?.playbook || '').toLowerCase();
      const description = String(tpl?.description || '').toLowerCase();
      return name.includes(q) || playbook.includes(q) || description.includes(q);
    });

    // Keep pinned templates at the top while preserving original order
    return list.sort((a, b) => {
      const aPinned = pinnedSet.has(String(a?.id)) ? 0 : 1;
      const bPinned = pinnedSet.has(String(b?.id)) ? 0 : 1;
      return aPinned - bPinned;
    });
  }, [templates, searchQuery, selectedViewId, pinnedSet]);

  const renderTemplateCard = ({ item }) => {
    const appLabel = String(item?.app || 'ansible').toLowerCase();
    const typeLabel = item?.type ? String(item.type).toLowerCase() : '';
    const isPinned = pinnedSet.has(String(item?.id));
    const lastTask =
      item?.last_task || latestTaskByTemplate[String(item?.id)] || null;
    const lastRunTime = lastTask
      ? formatRelativeTime(lastTask.created || lastTask.start, language)
      : '';

    return (
      <TouchableOpacity
        onPress={() => onSelectTemplate?.(item)}
        activeOpacity={0.82}
        style={{
          backgroundColor: colors.card,
          borderColor: isPinned ? colors.primaryBorder : colors.border,
          borderWidth: 1,
          borderRadius: Math.min(cardRadius, 18),
          padding: 14,
          marginBottom: 10,
        }}
      >
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-3">
            <Text
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-sm font-bold leading-5"
            >
              {item.name}
            </Text>

            {item.playbook ? (
              <View style={{ gap: 5 }} className="flex-row items-center mt-1.5">
                <FileCode2 size={13} color={colors.tag} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: colors.tag,
                    fontFamily: monoFont,
                    fontSize: 11,
                  }}
                  className="flex-1"
                >
                  {item.playbook}
                </Text>
              </View>
            ) : null}

            {/* Compact badges */}
            <View
              style={{ gap: 6, marginTop: 8 }}
              className="flex-row items-center flex-wrap"
            >
              <View
                style={{
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                  borderWidth: 1,
                  borderRadius: 6,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontFamily: monoFont,
                    fontSize: 10,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                  }}
                >
                  {appLabel}
                </Text>
              </View>

              {typeLabel ? (
                <View
                  style={{
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 6,
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                  }}
                >
                  <Text
                    style={{
                      color: colors.mutedForeground,
                      fontFamily: monoFont,
                      fontSize: 10,
                      fontWeight: '600',
                      textTransform: 'uppercase',
                    }}
                  >
                    {typeLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={{ gap: 6 }} className="flex-row items-center">
            {onTogglePin && (
              <TouchableOpacity
                onPress={() => onTogglePin(item.id)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel={
                  isPinned ? t('templates.unpinLabel') : t('templates.pinLabel')
                }
                style={{
                  backgroundColor: isPinned ? colors.primarySoftStrong : colors.background,
                  borderColor: isPinned ? colors.primaryBorder : colors.border,
                  borderWidth: 1,
                  borderRadius: isTerminal ? 8 : 10,
                  padding: 8,
                }}
              >
                <Pin
                  size={14}
                  color={isPinned ? colors.primary : colors.mutedForeground}
                />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => onPressRun?.(item)}
              activeOpacity={0.82}
              style={{
                backgroundColor: colors.primary,
                borderRadius: isTerminal ? 8 : 12,
                paddingHorizontal: 14,
                paddingVertical: 9,
                gap: 6,
              }}
              className="flex-row items-center"
            >
              <Play
                size={13}
                color={colors.primaryForeground}
                fill={colors.primaryForeground}
              />
              <Text
                style={{
                  color: colors.primaryForeground,
                  fontFamily: monoFont,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                {t('templates.runButton')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {item.description ? (
          <Text
            numberOfLines={2}
            style={{ color: colors.mutedForeground }}
            className="text-xs mt-2.5 leading-4"
          >
            {item.description}
          </Text>
        ) : null}

        {/* Last Task Status Strip */}
        <View
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: colors.borderSubtle,
          }}
          className="flex-row items-center justify-between"
        >
          {lastTask ? (
            <>
              <View style={{ gap: 7 }} className="flex-row items-center">
                <Text
                  style={{
                    color: colors.mutedForeground,
                    fontFamily: monoFont,
                    fontSize: 10.5,
                  }}
                >
                  {t('templates.lastRunLabel')}:
                </Text>
                <StatusBadge status={lastTask.status} compact />
              </View>
              <View style={{ gap: 4 }} className="flex-row items-center">
                <Clock size={11} color={colors.subtleForeground} />
                <Text
                  style={{
                    color: colors.mutedForeground,
                    fontFamily: monoFont,
                    fontSize: 10.5,
                  }}
                >
                  {lastRunTime || `#${lastTask.id}`}
                </Text>
              </View>
            </>
          ) : (
            <Text
              style={{
                color: colors.subtleForeground,
                fontFamily: monoFont,
                fontSize: 10.5,
              }}
            >
              {t('templates.noRunsYet')}
            </Text>
          )}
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
      {/* Header + Search + Views chips */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
        }}
      >
        <Text
          style={{ color: colors.foreground, fontFamily: monoFont }}
          className="text-base font-bold mb-2.5"
        >
          {isTerminal ? `> ${t('templates.title')}` : t('templates.title')}
        </Text>

        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 9,
          }}
          className="flex-row items-center"
        >
          <Search size={15} color={colors.subtleForeground} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={terminal?.placeholder || t('templates.searchPlaceholder')}
            placeholderTextColor={colors.subtleForeground}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              flex: 1,
              color: colors.foreground,
              fontFamily: monoFont,
              fontSize: 13,
              marginLeft: 8,
              padding: 0,
            }}
          />
          {searchQuery ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={15} color={colors.mutedForeground} />
            </TouchableOpacity>
          ) : null}
        </View>

        {(views.length > 0 || pinnedSet.size > 0) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 7, paddingTop: 10 }}
          >
            <TouchableOpacity
              onPress={() => setSelectedViewId('all')}
              activeOpacity={0.75}
              style={{
                backgroundColor:
                  selectedViewId === 'all' ? colors.primarySoftStrong : colors.card,
                borderColor:
                  selectedViewId === 'all' ? colors.primary : colors.border,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
              }}
            >
              <Text
                style={{
                  color:
                    selectedViewId === 'all'
                      ? colors.primary
                      : colors.foregroundSecondary,
                  fontFamily: monoFont,
                  fontSize: 11,
                  fontWeight: selectedViewId === 'all' ? '700' : '500',
                }}
              >
                {t('templates.allViews')}
              </Text>
            </TouchableOpacity>

            {pinnedSet.size > 0 && (
              <TouchableOpacity
                onPress={() => setSelectedViewId('pinned')}
                activeOpacity={0.75}
                style={{
                  backgroundColor:
                    selectedViewId === 'pinned' ? colors.primarySoftStrong : colors.card,
                  borderColor:
                    selectedViewId === 'pinned' ? colors.primary : colors.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  gap: 4,
                }}
                className="flex-row items-center"
              >
                <Pin
                  size={10}
                  color={
                    selectedViewId === 'pinned'
                      ? colors.primary
                      : colors.foregroundSecondary
                  }
                />
                <Text
                  style={{
                    color:
                      selectedViewId === 'pinned'
                        ? colors.primary
                        : colors.foregroundSecondary,
                    fontFamily: monoFont,
                    fontSize: 11,
                    fontWeight: selectedViewId === 'pinned' ? '700' : '500',
                  }}
                >
                  {t('templates.pinnedFilter')}
                </Text>
              </TouchableOpacity>
            )}

            {views.map((view) => {
              const active = String(selectedViewId) === String(view.id);
              return (
                <TouchableOpacity
                  key={`view-${view.id}`}
                  onPress={() => setSelectedViewId(String(view.id))}
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: active
                      ? colors.primarySoftStrong
                      : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                  }}
                >
                  <Text
                    style={{
                      color: active
                        ? colors.primary
                        : colors.foregroundSecondary,
                      fontFamily: monoFont,
                      fontSize: 11,
                      fontWeight: active ? '700' : '500',
                    }}
                  >
                    {view.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Main Content */}
      {isLoading && templates.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text
            style={{ color: colors.mutedForeground, fontFamily: monoFont }}
            className="text-xs mt-3"
          >
            {t('common.loading')}
          </Text>
        </View>
      ) : error && templates.length === 0 ? (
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
            {t('templates.errorTitle')}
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
          data={filteredTemplates}
          keyExtractor={(item, idx) =>
            item?.id !== undefined ? String(item.id) : `tpl-${idx}`
          }
          renderItem={renderTemplateCard}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 28,
            flexGrow: filteredTemplates.length === 0 ? 1 : undefined,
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
                <FileCode2 size={24} color={colors.subtleForeground} />
              </View>
              <Text
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="text-sm font-bold text-center mb-1"
              >
                {templates.length === 0
                  ? t('templates.emptyTitle')
                  : t('templates.emptySearchTitle')}
              </Text>
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs text-center leading-5 max-w-[260px]"
              >
                {templates.length === 0
                  ? t('templates.emptyBody')
                  : t('templates.emptySearchBody', { query: searchQuery.trim() })}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
