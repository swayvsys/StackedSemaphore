import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  RefreshControl,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  CalendarClock,
  Server,
  Braces,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Lock,
  FolderGit2,
  GitBranch,
  Info,
  History,
  Edit3,
} from 'lucide-react-native';
import ScheduleEditModal from '../components/ScheduleEditModal';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import {
  fetchInventory,
  fetchTaskOutput,
} from '../services/semaphoreApi';
import {
  formatCronSummary,
  extractHostsFromTaskOutput,
  findLatestTaskForInventory,
} from '../utils/taskHelpers';
import { formatRelativeTime } from '../utils/formatDate';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function parseEnvPayload(env) {
  const result = { jsonText: '', envText: '', secretKeys: [] };
  if (!env) return result;

  if (typeof env.json === 'string' && env.json.trim() && env.json.trim() !== '{}') {
    try {
      result.jsonText = JSON.stringify(JSON.parse(env.json), null, 2);
    } catch (_err) {
      result.jsonText = env.json.trim();
    }
  }
  if (typeof env.env === 'string' && env.env.trim() && env.env.trim() !== '{}') {
    try {
      result.envText = JSON.stringify(JSON.parse(env.env), null, 2);
    } catch (_err) {
      result.envText = env.env.trim();
    }
  }
  if (Array.isArray(env.secrets)) {
    result.secretKeys = env.secrets
      .map((s) => (typeof s === 'string' ? s : s?.name || ''))
      .filter(Boolean);
  }
  return result;
}

export default function OpsScreen({
  serverUrl = '',
  apiToken = '',
  projectId = '',
  activeProject = null,
  schedules = [],
  inventories = [],
  environments = [],
  events = [],
  repositories = [],
  tasks = [],
  templates = [],
  templatesById = {},
  isRefreshing = false,
  isLoading = false,
  onRefresh,
  onToggleSchedule,
  onUpdateSchedule,
  onOpenProjectSwitcher,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
  const { t, language } = useI18n();

  const [section, setSection] = useState('schedules');
  const [togglingId, setTogglingId] = useState(null);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleSaveError, setScheduleSaveError] = useState(null);
  const [expandedInv, setExpandedInv] = useState({});
  const [expandedEnv, setExpandedEnv] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [copiedHostMsg, setCopiedHostMsg] = useState('');

  // Per-inventory lazy details: static content fallback & file-based host discovery
  const [invDetails, setInvDetails] = useState({});
  const [invHostsState, setInvHostsState] = useState({});

  const reposById = useMemo(() => {
    const map = {};
    for (const repo of repositories) {
      if (repo && repo.id !== undefined) {
        map[String(repo.id)] = repo;
      }
    }
    return map;
  }, [repositories]);

  const resolveInventoryRepo = (inv) => {
    if (!inv) return null;
    if (inv.repository_id !== undefined && inv.repository_id !== null) {
      const direct = reposById[String(inv.repository_id)];
      if (direct) return direct;
    }
    const matchingTpl = templates.find(
      (tpl) =>
        tpl &&
        String(tpl.inventory_id) === String(inv.id) &&
        tpl.repository_id !== undefined &&
        tpl.repository_id !== null
    );
    if (matchingTpl) {
      return reposById[String(matchingTpl.repository_id)] || null;
    }
    return null;
  };

  const handleToggleInventory = async (inv) => {
    const nextOpen = !expandedInv[inv.id];
    setExpandedInv((prev) => ({ ...prev, [inv.id]: nextOpen }));
    if (!nextOpen || !projectId || !serverUrl || !apiToken) return;

    const isFileType = String(inv.type || '').toLowerCase() === 'file';

    if (isFileType) {
      const latestTask = findLatestTaskForInventory(inv.id, tasks, templates);
      if (!latestTask) {
        setInvHostsState((prev) => ({
          ...prev,
          [inv.id]: { loading: false, taskId: null, hosts: [] },
        }));
        return;
      }

      const cached = invHostsState[inv.id];
      if (cached && cached.taskId === latestTask.id && !cached.loading) {
        return;
      }

      setInvHostsState((prev) => ({
        ...prev,
        [inv.id]: { loading: true, taskId: latestTask.id, hosts: [] },
      }));

      try {
        const outputLines = await fetchTaskOutput({
          serverUrl,
          apiToken,
          projectId,
          taskId: latestTask.id,
        });
        const hosts = extractHostsFromTaskOutput(outputLines);
        setInvHostsState((prev) => ({
          ...prev,
          [inv.id]: { loading: false, taskId: latestTask.id, hosts },
        }));
      } catch (_err) {
        setInvHostsState((prev) => ({
          ...prev,
          [inv.id]: { loading: false, taskId: latestTask.id, hosts: [] },
        }));
      }
      return;
    }

    // For static / static-yaml inventories: fetch single record if list payload omitted body
    const currentBody = String(inv.inventory || '').trim();
    if (!currentBody && !invDetails[inv.id]) {
      try {
        const detail = await fetchInventory({
          serverUrl,
          apiToken,
          projectId,
          inventoryId: inv.id,
        });
        if (detail) {
          setInvDetails((prev) => ({ ...prev, [inv.id]: detail }));
        }
      } catch (_err) {
        // non-fatal
      }
    }
  };

  const handleToggleSchedule = async (schedule, nextActive) => {
    if (!onToggleSchedule || togglingId !== null) return;
    setTogglingId(schedule.id);
    try {
      await onToggleSchedule(schedule, nextActive);
    } catch (err) {
      Alert.alert(
        t('common.error'),
        err?.message || t('ops.scheduleToggleError')
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveSchedule = async ({ schedule, name, active, cronFormat }) => {
    if (!onUpdateSchedule || isSavingSchedule) return;
    setIsSavingSchedule(true);
    setScheduleSaveError(null);
    try {
      await onUpdateSchedule(schedule, { name, active, cronFormat });
      setEditingSchedule(null);
    } catch (err) {
      setScheduleSaveError(err?.message || t('scheduleModal.saveError'));
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await Clipboard.setStringAsync(text || '');
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch (_err) {
      // ignore
    }
  };

  const handleCopyHost = async (host) => {
    try {
      await Clipboard.setStringAsync(host || '');
      setCopiedHostMsg(t('ops.invHostCopied', { host }));
      setTimeout(() => setCopiedHostMsg(''), 1800);
    } catch (_err) {
      // ignore
    }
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

  const tabs = [
    { id: 'schedules', label: t('ops.tabSchedules'), count: schedules.length },
    { id: 'inventories', label: t('ops.tabInventories'), count: inventories.length },
    { id: 'environments', label: t('ops.tabEnvironments'), count: environments.length },
    { id: 'events', label: t('ops.tabEvents'), count: events.length },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header + Segmented Tabs */}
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
            {isTerminal ? `> ${t('ops.title')}` : t('ops.title')}
          </Text>
          {section !== 'schedules' && (
            <View
              style={{
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
                gap: 4,
              }}
              className="flex-row items-center"
            >
              <Lock size={10} color={colors.primary} />
              <Text
                style={{
                  color: colors.primary,
                  fontFamily: MONO_FONT,
                  fontSize: 9.5,
                  fontWeight: '700',
                }}
              >
                {t('ops.readOnlyBadge')}
              </Text>
            </View>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {tabs.map((tab) => {
            const active = section === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setSection(tab.id)}
                activeOpacity={0.78}
                style={{
                  backgroundColor: active ? colors.primarySoftStrong : colors.card,
                  borderColor: active ? colors.primaryBorder : colors.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingVertical: 6,
                  paddingHorizontal: 11,
                }}
                className="items-center justify-center"
              >
                <Text
                  numberOfLines={1}
                  style={{
                    color: active ? colors.primary : colors.mutedForeground,
                    fontFamily: monoFont,
                    fontSize: 11,
                    fontWeight: active ? '700' : '500',
                  }}
                >
                  {tab.label} ({tab.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 28, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {isLoading &&
        schedules.length === 0 &&
        inventories.length === 0 &&
        environments.length === 0 ? (
          <View className="flex-1 items-center justify-center py-12">
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : null}

        {/* Schedules */}
        {section === 'schedules' &&
          (schedules.length === 0 ? (
            <View className="flex-1 items-center justify-center py-12">
              <CalendarClock size={26} color={colors.subtleForeground} />
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs text-center mt-2.5"
              >
                {t('ops.schedulesEmpty')}
              </Text>
            </View>
          ) : (
            schedules.map((sched) => {
              const tpl = templatesById[String(sched.template_id)];
              const isActive = Boolean(sched.active);
              const cronText = formatCronSummary(sched.cron_format, language);
              return (
                <View
                  key={`sched-${sched.id}`}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: isActive ? colors.primaryBorder : colors.border,
                    borderWidth: 1,
                    borderRadius: Math.min(cardRadius, 16),
                    padding: 14,
                    marginBottom: 10,
                  }}
                  className="flex-row items-center justify-between"
                >
                  <TouchableOpacity
                    disabled={!onUpdateSchedule}
                    onPress={() => {
                      setScheduleSaveError(null);
                      setEditingSchedule(sched);
                    }}
                    activeOpacity={0.75}
                    className="flex-1 pr-3"
                  >
                    <Text
                      style={{ color: colors.foreground, fontFamily: monoFont }}
                      className="text-sm font-bold"
                    >
                      {sched.name || tpl?.name || `Schedule #${sched.id}`}
                    </Text>
                    {tpl?.name ? (
                      <Text
                        numberOfLines={1}
                        style={{ color: colors.tag, fontFamily: monoFont }}
                        className="text-[11px] mt-0.5"
                      >
                        {tpl.name}
                      </Text>
                    ) : null}
                    <View
                      style={{ gap: 8, marginTop: 7 }}
                      className="flex-row items-center flex-wrap"
                    >
                      <View
                        style={{
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                          borderWidth: 1,
                          borderRadius: 6,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                        }}
                      >
                        <Text
                          style={{
                            color: colors.foregroundSecondary,
                            fontFamily: MONO_FONT,
                            fontSize: 10.5,
                          }}
                        >
                          {sched.cron_format}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: isActive ? colors.success : colors.mutedForeground,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        {cronText} · {isActive ? t('ops.scheduleActive') : t('ops.schedulePaused')}
                      </Text>
                    </View>
                    {onUpdateSchedule && (
                      <Text
                        style={{ color: colors.subtleForeground, fontSize: 10, marginTop: 5 }}
                      >
                        {t('ops.scheduleEditHint')}
                      </Text>
                    )}
                  </TouchableOpacity>

                  <View style={{ gap: 6 }} className="flex-row items-center">
                    {onUpdateSchedule && (
                      <TouchableOpacity
                        onPress={() => {
                          setScheduleSaveError(null);
                          setEditingSchedule(sched);
                        }}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityLabel={t('scheduleModal.title')}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 9,
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                          borderWidth: 1,
                        }}
                        className="items-center justify-center"
                      >
                        <Edit3 size={14} color={colors.primary} />
                      </TouchableOpacity>
                    )}
                    <Switch
                      value={isActive}
                      disabled={togglingId === sched.id}
                      onValueChange={(val) => handleToggleSchedule(sched, val)}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor={
                        isActive ? colors.foreground : colors.mutedForeground
                      }
                    />
                  </View>
                </View>
              );
            })
          ))}

        {/* Inventories (Read-Only) */}
        {section === 'inventories' && (
          <>
            {copiedHostMsg ? (
              <View
                style={{
                  backgroundColor: colors.successSoft,
                  borderColor: colors.successBorder,
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  marginBottom: 10,
                  gap: 6,
                }}
                className="flex-row items-center"
              >
                <Check size={13} color={colors.success} />
                <Text
                  style={{
                    color: colors.success,
                    fontFamily: MONO_FONT,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {copiedHostMsg}
                </Text>
              </View>
            ) : null}

            {inventories.length === 0 ? (
              <View className="flex-1 items-center justify-center py-12">
                <Server size={26} color={colors.subtleForeground} />
                <Text
                  style={{ color: colors.mutedForeground }}
                  className="text-xs text-center mt-2.5"
                >
                  {t('ops.inventoriesEmpty')}
                </Text>
              </View>
            ) : (
              inventories.map((inv) => {
                const isOpen = Boolean(expandedInv[inv.id]);
                const isFileType = String(inv.type || '').toLowerCase() === 'file';
                const detailInv = invDetails[inv.id] || inv;
                const content = String(detailInv.inventory || '').trim();
                const copyKey = `inv-${inv.id}`;
                const repo = isFileType ? resolveInventoryRepo(inv) : null;
                const hostState = invHostsState[inv.id] || null;

                return (
                  <View
                    key={copyKey}
                    style={{
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      borderWidth: 1,
                      borderRadius: Math.min(cardRadius, 16),
                      marginBottom: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => handleToggleInventory(inv)}
                      activeOpacity={0.76}
                      style={{ padding: 14 }}
                      className="flex-row items-center justify-between"
                    >
                      <View className="flex-1 pr-3">
                        <Text
                          style={{ color: colors.foreground, fontFamily: monoFont }}
                          className="text-sm font-bold"
                        >
                          {inv.name}
                        </Text>
                        <View
                          style={{ gap: 6, marginTop: 4 }}
                          className="flex-row items-center flex-wrap"
                        >
                          <View
                            style={{
                              backgroundColor: colors.secondary,
                              borderColor: colors.border,
                              borderWidth: 1,
                              borderRadius: 6,
                              paddingHorizontal: 6,
                              paddingVertical: 1.5,
                            }}
                          >
                            <Text
                              style={{
                                color: colors.tag,
                                fontFamily: MONO_FONT,
                                fontSize: 10,
                                textTransform: 'uppercase',
                              }}
                            >
                              {inv.type || 'static'}
                            </Text>
                          </View>
                          <Text
                            style={{ color: colors.mutedForeground, fontSize: 10.5 }}
                          >
                            {t('ops.inventoryReadOnly')}
                          </Text>
                        </View>
                      </View>
                      {isOpen ? (
                        <ChevronUp size={16} color={colors.mutedForeground} />
                      ) : (
                        <ChevronDown size={16} color={colors.mutedForeground} />
                      )}
                    </TouchableOpacity>

                    {isOpen && (
                      <View
                        style={{
                          borderTopWidth: 1,
                          borderTopColor: colors.borderSubtle,
                          backgroundColor: colors.background,
                          padding: 12,
                          gap: 10,
                        }}
                      >
                        {isFileType ? (
                          <>
                            {/* File path row */}
                            <View>
                              <View className="flex-row items-center justify-between mb-1">
                                <Text
                                  style={{ color: colors.primary, fontFamily: MONO_FONT }}
                                  className="text-[10px] font-bold uppercase"
                                >
                                  {t('ops.invFilePathLabel')}
                                </Text>
                                {content ? (
                                  <TouchableOpacity
                                    onPress={() => handleCopy(copyKey, content)}
                                    style={{
                                      backgroundColor: colors.card,
                                      borderColor: colors.border,
                                      borderWidth: 1,
                                      borderRadius: 7,
                                      paddingHorizontal: 8,
                                      paddingVertical: 3,
                                      gap: 4,
                                    }}
                                    className="flex-row items-center"
                                  >
                                    {copiedId === copyKey ? (
                                      <Check size={11} color={colors.success} />
                                    ) : (
                                      <Copy size={11} color={colors.mutedForeground} />
                                    )}
                                    <Text
                                      style={{
                                        color:
                                          copiedId === copyKey
                                            ? colors.success
                                            : colors.foregroundSecondary,
                                        fontFamily: MONO_FONT,
                                        fontSize: 10,
                                      }}
                                    >
                                      {copiedId === copyKey
                                        ? t('common.copied')
                                        : t('common.copy')}
                                    </Text>
                                  </TouchableOpacity>
                                ) : null}
                              </View>
                              <Text
                                selectable
                                style={{
                                  color: colors.foreground,
                                  fontFamily: MONO_FONT,
                                  fontSize: 11.5,
                                }}
                              >
                                {content || '—'}
                              </Text>
                            </View>

                            {/* Linked Repository Metadata */}
                            {repo ? (
                              <View
                                style={{
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                  borderWidth: 1,
                                  borderRadius: 10,
                                  padding: 10,
                                  gap: 4,
                                }}
                              >
                                <View style={{ gap: 5 }} className="flex-row items-center">
                                  <GitBranch size={12} color={colors.tag} />
                                  <Text
                                    style={{
                                      color: colors.tag,
                                      fontFamily: MONO_FONT,
                                      fontSize: 10,
                                      fontWeight: '700',
                                      textTransform: 'uppercase',
                                    }}
                                  >
                                    {t('ops.invRepoLabel')}
                                  </Text>
                                </View>
                                <Text
                                  style={{
                                    color: colors.foreground,
                                    fontFamily: MONO_FONT,
                                    fontSize: 11.5,
                                    fontWeight: '700',
                                  }}
                                >
                                  {repo.name}
                                  {repo.git_branch ? ` (${repo.git_branch})` : ''}
                                </Text>
                                {repo.git_url ? (
                                  <Text
                                    numberOfLines={2}
                                    selectable
                                    style={{
                                      color: colors.mutedForeground,
                                      fontFamily: MONO_FONT,
                                      fontSize: 10.5,
                                    }}
                                  >
                                    {repo.git_url}
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}

                            {/* Semaphore API limitation notice */}
                            <View
                              style={{
                                backgroundColor: colors.warningSoft,
                                borderColor: colors.warningBorder,
                                borderWidth: 1,
                                borderRadius: 10,
                                padding: 9,
                                gap: 7,
                              }}
                              className="flex-row items-start"
                            >
                              <Info size={13} color={colors.warning} />
                              <Text
                                style={{ color: colors.foregroundSecondary }}
                                className="flex-1 text-[11px] leading-4"
                              >
                                {t('ops.invFileApiNote')}
                              </Text>
                            </View>

                            {/* Discovered Hosts from latest task output */}
                            <View>
                              {hostState?.loading ? (
                                <View style={{ gap: 8 }} className="flex-row items-center py-2">
                                  <ActivityIndicator size="small" color={colors.primary} />
                                  <Text
                                    style={{
                                      color: colors.mutedForeground,
                                      fontFamily: MONO_FONT,
                                      fontSize: 11,
                                    }}
                                  >
                                    {t('ops.invHostsLoading')}
                                  </Text>
                                </View>
                              ) : hostState && hostState.hosts.length > 0 ? (
                                <>
                                  <Text
                                    style={{
                                      color: colors.primary,
                                      fontFamily: MONO_FONT,
                                      fontSize: 10,
                                      fontWeight: '700',
                                      textTransform: 'uppercase',
                                    }}
                                  >
                                    {t('ops.invHostsTitle', { id: hostState.taskId })}
                                  </Text>
                                  <Text
                                    style={{
                                      color: colors.mutedForeground,
                                      fontSize: 10.5,
                                      marginTop: 2,
                                      marginBottom: 8,
                                    }}
                                  >
                                    {t('ops.invHostsHint')}
                                  </Text>
                                  <View style={{ gap: 6 }} className="flex-row flex-wrap">
                                    {hostState.hosts.map((h) => {
                                      const dotColor =
                                        h.status === 'error'
                                          ? colors.destructive
                                          : h.status === 'changed'
                                          ? colors.warning
                                          : colors.success;
                                      return (
                                        <TouchableOpacity
                                          key={`host-${inv.id}-${h.host}`}
                                          onPress={() => handleCopyHost(h.host)}
                                          activeOpacity={0.75}
                                          style={{
                                            backgroundColor: colors.card,
                                            borderColor: colors.border,
                                            borderWidth: 1,
                                            borderRadius: 8,
                                            paddingHorizontal: 9,
                                            paddingVertical: 5,
                                            gap: 6,
                                          }}
                                          className="flex-row items-center"
                                        >
                                          <View
                                            style={{
                                              width: 7,
                                              height: 7,
                                              borderRadius: 3.5,
                                              backgroundColor: dotColor,
                                            }}
                                          />
                                          <Text
                                            style={{
                                              color: colors.foreground,
                                              fontFamily: MONO_FONT,
                                              fontSize: 11,
                                            }}
                                          >
                                            {h.host}
                                          </Text>
                                          {h.source === 'recap' ? (
                                            <Text
                                              style={{
                                                color: colors.subtleForeground,
                                                fontFamily: MONO_FONT,
                                                fontSize: 9.5,
                                              }}
                                            >
                                              {h.ok}/{h.changed}/{h.failed}
                                            </Text>
                                          ) : null}
                                        </TouchableOpacity>
                                      );
                                    })}
                                  </View>
                                </>
                              ) : (
                                <Text
                                  style={{
                                    color: colors.mutedForeground,
                                    fontSize: 11,
                                    lineHeight: 16,
                                  }}
                                >
                                  {t('ops.invHostsNone')}
                                </Text>
                              )}
                            </View>
                          </>
                        ) : content ? (
                          <>
                            <View className="flex-row justify-end">
                              <TouchableOpacity
                                onPress={() => handleCopy(copyKey, content)}
                                style={{
                                  backgroundColor: colors.card,
                                  borderColor: colors.border,
                                  borderWidth: 1,
                                  borderRadius: 7,
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  gap: 4,
                                }}
                                className="flex-row items-center"
                              >
                                {copiedId === copyKey ? (
                                  <Check size={12} color={colors.success} />
                                ) : (
                                  <Copy size={12} color={colors.mutedForeground} />
                                )}
                                <Text
                                  style={{
                                    color:
                                      copiedId === copyKey
                                        ? colors.success
                                        : colors.foregroundSecondary,
                                    fontFamily: MONO_FONT,
                                    fontSize: 10,
                                  }}
                                >
                                  {copiedId === copyKey
                                    ? t('common.copied')
                                    : t('common.copy')}
                                </Text>
                              </TouchableOpacity>
                            </View>
                            <Text
                              selectable
                              style={{
                                color: colors.foregroundSecondary,
                                fontFamily: MONO_FONT,
                                fontSize: 11,
                                lineHeight: 16,
                              }}
                            >
                              {content}
                            </Text>
                          </>
                        ) : (
                          <Text
                            style={{ color: colors.mutedForeground, fontFamily: MONO_FONT }}
                            className="text-xs"
                          >
                            {t('ops.envEmptyVars')}
                          </Text>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}

        {/* Environments (Read-Only) */}
        {section === 'environments' &&
          (environments.length === 0 ? (
            <View className="flex-1 items-center justify-center py-12">
              <Braces size={26} color={colors.subtleForeground} />
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs text-center mt-2.5"
              >
                {t('ops.environmentsEmpty')}
              </Text>
            </View>
          ) : (
            environments.map((env) => {
              const isOpen = Boolean(expandedEnv[env.id]);
              const parsed = parseEnvPayload(env);
              return (
                <View
                  key={`env-${env.id}`}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: Math.min(cardRadius, 16),
                    marginBottom: 10,
                    overflow: 'hidden',
                  }}
                >
                  <TouchableOpacity
                    onPress={() =>
                      setExpandedEnv((prev) => ({ ...prev, [env.id]: !prev[env.id] }))
                    }
                    activeOpacity={0.76}
                    style={{ padding: 14 }}
                    className="flex-row items-center justify-between"
                  >
                    <View className="flex-1 pr-3">
                      <Text
                        style={{ color: colors.foreground, fontFamily: monoFont }}
                        className="text-sm font-bold"
                      >
                        {env.name}
                      </Text>
                      <Text
                        style={{ color: colors.mutedForeground, fontSize: 10.5, marginTop: 2 }}
                      >
                        ID #{env.id}
                      </Text>
                    </View>
                    {isOpen ? (
                      <ChevronUp size={16} color={colors.mutedForeground} />
                    ) : (
                      <ChevronDown size={16} color={colors.mutedForeground} />
                    )}
                  </TouchableOpacity>
                  {isOpen && (
                    <View
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: colors.borderSubtle,
                        backgroundColor: colors.background,
                        padding: 12,
                        gap: 10,
                      }}
                    >
                      {parsed.jsonText ? (
                        <View>
                          <Text
                            style={{ color: colors.primary, fontFamily: MONO_FONT }}
                            className="text-[10px] font-bold uppercase mb-1"
                          >
                            {t('ops.envVarsLabel')}
                          </Text>
                          <Text
                            selectable
                            style={{
                              color: colors.foregroundSecondary,
                              fontFamily: MONO_FONT,
                              fontSize: 11,
                              lineHeight: 16,
                            }}
                          >
                            {parsed.jsonText}
                          </Text>
                        </View>
                      ) : null}

                      {parsed.envText ? (
                        <View>
                          <Text
                            style={{ color: colors.tag, fontFamily: MONO_FONT }}
                            className="text-[10px] font-bold uppercase mb-1"
                          >
                            ENV
                          </Text>
                          <Text
                            selectable
                            style={{
                              color: colors.foregroundSecondary,
                              fontFamily: MONO_FONT,
                              fontSize: 11,
                              lineHeight: 16,
                            }}
                          >
                            {parsed.envText}
                          </Text>
                        </View>
                      ) : null}

                      {parsed.secretKeys.length > 0 ? (
                        <View>
                          <Text
                            style={{ color: colors.warning, fontFamily: MONO_FONT }}
                            className="text-[10px] font-bold uppercase mb-1"
                          >
                            {t('ops.envSecretsLabel')}
                          </Text>
                          <View style={{ gap: 5 }} className="flex-row flex-wrap">
                            {parsed.secretKeys.map((keyName, idx) => (
                              <View
                                key={`sec-${env.id}-${idx}`}
                                style={{
                                  backgroundColor: colors.warningSoft,
                                  borderColor: colors.warningBorder,
                                  borderWidth: 1,
                                  borderRadius: 6,
                                  paddingHorizontal: 7,
                                  paddingVertical: 2,
                                }}
                              >
                                <Text
                                  style={{
                                    color: colors.warning,
                                    fontFamily: MONO_FONT,
                                    fontSize: 10.5,
                                  }}
                                >
                                  {keyName}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null}

                      {!parsed.jsonText &&
                      !parsed.envText &&
                      parsed.secretKeys.length === 0 ? (
                        <Text
                          style={{ color: colors.mutedForeground, fontFamily: MONO_FONT }}
                          className="text-xs"
                        >
                          {t('ops.envEmptyVars')}
                        </Text>
                      ) : null}
                    </View>
                  )}
                </View>
              );
            })
          ))}

        {/* Project Activity / Audit Events */}
        {section === 'events' &&
          (events.length === 0 ? (
            <View className="flex-1 items-center justify-center py-12">
              <History size={26} color={colors.subtleForeground} />
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-xs text-center mt-2.5"
              >
                {t('ops.eventsEmpty')}
              </Text>
            </View>
          ) : (
            events.map((ev, idx) => (
              <View
                key={`ev-${ev.id ?? idx}-${idx}`}
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 14),
                  padding: 12,
                  marginBottom: 8,
                }}
              >
                <View className="flex-row items-center justify-between mb-1">
                  <View style={{ gap: 6 }} className="flex-row items-center">
                    {ev.object_type ? (
                      <View
                        style={{
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primaryBorder,
                          borderWidth: 1,
                          borderRadius: 5,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                        }}
                      >
                        <Text
                          style={{
                            color: colors.primary,
                            fontFamily: MONO_FONT,
                            fontSize: 9.5,
                            fontWeight: '700',
                            textTransform: 'uppercase',
                          }}
                        >
                          {ev.object_type}
                        </Text>
                      </View>
                    ) : null}
                    <Text
                      style={{
                        color: colors.foregroundSecondary,
                        fontFamily: MONO_FONT,
                        fontSize: 11,
                        fontWeight: '600',
                      }}
                    >
                      {ev.username || t('ops.eventSystemUser')}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.mutedForeground,
                      fontFamily: MONO_FONT,
                      fontSize: 10,
                    }}
                  >
                    {formatRelativeTime(ev.created, language)}
                  </Text>
                </View>
                <Text
                  style={{ color: colors.foreground, fontSize: 12, lineHeight: 17 }}
                >
                  {ev.description || '—'}
                </Text>
              </View>
            ))
          ))}
      </ScrollView>

      <ScheduleEditModal
        visible={Boolean(editingSchedule)}
        schedule={editingSchedule}
        templateName={
          editingSchedule
            ? templatesById[String(editingSchedule.template_id)]?.name || ''
            : ''
        }
        isSubmitting={isSavingSchedule}
        error={scheduleSaveError}
        onCancel={() => {
          if (!isSavingSchedule) {
            setEditingSchedule(null);
            setScheduleSaveError(null);
          }
        }}
        onSave={handleSaveSchedule}
      />
    </View>
  );
}
