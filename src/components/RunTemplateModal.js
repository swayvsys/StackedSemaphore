import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
} from 'react-native';
import {
  Play,
  X,
  ShieldAlert,
  AlertCircle,
  Terminal,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  CheckSquare,
  Square,
  Bug,
  GitCompare,
  FlaskConical,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import {
  fetchTemplate,
  fetchTemplateTasks,
  fetchTaskOutput,
} from '../services/semaphoreApi';
import { formatRelativeTime } from '../utils/formatDate';
import {
  extractHostsFromStaticInventory,
  extractHostsFromTaskOutput,
  findLatestTaskForInventory,
  parseTagList,
  toggleLimitHost,
} from '../utils/taskHelpers';
import {
  normalizeSurveyVars,
  buildInitialSurveyValues,
  validateSurveyValues,
  serializeSurveyEnvironment,
} from '../utils/surveyHelpers';

export default function RunTemplateModal(props) {
  const { visible, template = null, initialOverrides = null } = props;
  if (!template) return null;

  const rerunKey = initialOverrides?.isRerun ? `rerun-${initialOverrides.sourceTaskId || '1'}` : 'run';
  return (
    <RunTemplateModalInner
      key={`${visible ? 'open' : 'closed'}-${template.id ?? 'none'}-${rerunKey}`}
      {...props}
    />
  );
}

function RunTemplateModalInner({
  visible,
  template,
  projectName = '',
  serverUrl = '',
  apiToken = '',
  projectId = '',
  cachedTasks = [],
  inventories = [],
  templates = [],
  initialOverrides = null,
  isSubmitting = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const { colors, monoFont, cardRadius } = useTheme();
  const { t, language } = useI18n();

  const initialSurvey = normalizeSurveyVars(template?.survey_vars);

  const [limit, setLimit] = useState(initialOverrides?.limit || '');
  const [message, setMessage] = useState(initialOverrides?.message || '');
  const [dryRun, setDryRun] = useState(Boolean(initialOverrides?.dryRun));
  const [diff, setDiff] = useState(Boolean(initialOverrides?.diff));
  const [debug, setDebug] = useState(Boolean(initialOverrides?.debug));
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [tags, setTags] = useState(initialOverrides?.tags || '');
  const [skipTags, setSkipTags] = useState(initialOverrides?.skipTags || '');

  const [surveyVars, setSurveyVars] = useState(initialSurvey);
  const [surveyValues, setSurveyValues] = useState(() =>
    buildInitialSurveyValues(initialSurvey)
  );
  const [revealedSecrets, setRevealedSecrets] = useState({});
  const [loadingTemplate, setLoadingTemplate] = useState(
    Boolean(visible && serverUrl && apiToken && projectId && template?.id && initialSurvey.length === 0)
  );
  const [buildTemplateId, setBuildTemplateId] = useState(
    template?.type === 'deploy' && template?.build_template_id ? template.build_template_id : null
  );
  const [buildTasks, setBuildTasks] = useState([]);
  const [loadingBuilds, setLoadingBuilds] = useState(false);
  const [selectedBuildTaskId, setSelectedBuildTaskId] = useState(null);
  const [resolvedInventoryId, setResolvedInventoryId] = useState(
    template?.inventory_id ?? null
  );
  const [suggestedHosts, setSuggestedHosts] = useState([]);
  const [loadingHosts, setLoadingHosts] = useState(false);
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (!visible || !serverUrl || !apiToken || !projectId || !template?.id) {
      return undefined;
    }
    let active = true;

    fetchTemplate({
      serverUrl,
      apiToken,
      projectId,
      templateId: template.id,
    })
      .then((detail) => {
        if (!active || !detail) return;
        const normalized = normalizeSurveyVars(detail.survey_vars);
        if (normalized.length > 0) {
          setSurveyVars(normalized);
          setSurveyValues((prev) => {
            const next = buildInitialSurveyValues(normalized);
            for (const key of Object.keys(next)) {
              if (prev[key] !== undefined && prev[key] !== '') {
                next[key] = prev[key];
              }
            }
            return next;
          });
        }
        if (
          (detail.type === 'deploy' || template.type === 'deploy') &&
          detail.build_template_id
        ) {
          setBuildTemplateId(detail.build_template_id);
        }
        if (detail.inventory_id !== undefined && detail.inventory_id !== null) {
          setResolvedInventoryId(detail.inventory_id);
        }
      })
      .catch(() => {
        // Non-fatal: template list metadata is still usable
      })
      .finally(() => {
        if (active) setLoadingTemplate(false);
      });

    return () => {
      active = false;
    };
  }, [visible, serverUrl, apiToken, projectId, template?.id, template?.type]);

  useEffect(() => {
    if (!visible || !buildTemplateId || !serverUrl || !apiToken || !projectId) {
      return undefined;
    }
    let active = true;
    const fallbackBuilds = (Array.isArray(cachedTasks) ? cachedTasks : []).filter(
      (item) =>
        String(item?.template_id) === String(buildTemplateId) &&
        String(item?.status || '').toLowerCase() === 'success'
    );

    fetchTemplateTasks({
      serverUrl,
      apiToken,
      projectId,
      templateId: buildTemplateId,
    })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res)
          ? res.filter((item) => String(item?.status || '').toLowerCase() === 'success')
          : fallbackBuilds;
        setBuildTasks(list.slice(0, 8));
      })
      .catch(() => {
        if (active) setBuildTasks(fallbackBuilds.slice(0, 8));
      })
      .finally(() => {
        if (active) setLoadingBuilds(false);
      });

    return () => {
      active = false;
    };
  }, [visible, buildTemplateId, serverUrl, apiToken, projectId, cachedTasks]);

  useEffect(() => {
    if (!visible || !resolvedInventoryId) return undefined;
    let active = true;

    const inv = (Array.isArray(inventories) ? inventories : []).find(
      (item) => item && String(item.id) === String(resolvedInventoryId)
    );

    if (inv && String(inv.type || '').toLowerCase() !== 'file' && inv.inventory) {
      const staticHosts = extractHostsFromStaticInventory(inv.inventory);
      Promise.resolve().then(() => {
        if (active) {
          setSuggestedHosts(staticHosts);
          setLoadingHosts(false);
        }
      });
      return () => {
        active = false;
      };
    }

    if (!serverUrl || !apiToken || !projectId) return undefined;
    const latestTask = findLatestTaskForInventory(
      resolvedInventoryId,
      cachedTasks,
      templates
    );
    if (!latestTask) return undefined;

    fetchTaskOutput({
      serverUrl,
      apiToken,
      projectId,
      taskId: latestTask.id,
    })
      .then((lines) => {
        if (!active) return;
        const hosts = extractHostsFromTaskOutput(lines).map((h) => h.host);
        setSuggestedHosts(hosts.slice(0, 24));
      })
      .catch(() => {
        // non-fatal
      })
      .finally(() => {
        if (active) setLoadingHosts(false);
      });

    return () => {
      active = false;
    };
  }, [
    visible,
    resolvedInventoryId,
    inventories,
    cachedTasks,
    templates,
    serverUrl,
    apiToken,
    projectId,
  ]);

  const handleConfirm = () => {
    if (isSubmitting) return;
    setLocalError(null);

    if (surveyVars.length > 0) {
      const check = validateSurveyValues(surveyVars, surveyValues);
      if (!check.valid) {
        if (check.missingNames.length > 0) {
          setLocalError(
            t('runModal.surveyMissingError', {
              fields: check.missingNames.join(', '),
            })
          );
          return;
        }
        if (check.invalidIntNames.length > 0) {
          setLocalError(
            t('runModal.surveyIntError', {
              fields: check.invalidIntNames.join(', '),
            })
          );
          return;
        }
      }
    }

    const { environmentJson } = serializeSurveyEnvironment(surveyVars, surveyValues);

    onConfirm?.({
      template,
      limit: limit.trim(),
      message: message.trim(),
      dryRun,
      diff,
      debug,
      tags: tags.trim(),
      skipTags: skipTags.trim(),
      environmentJson,
      buildTaskId: selectedBuildTaskId,
    });
  };

  const renderToggleChip = ({ active, label, Icon, onPress, accentColor }) => {
    const color = accentColor || colors.primary;
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={isSubmitting}
        activeOpacity={0.78}
        style={{
          backgroundColor: active ? colors.primarySoftStrong : colors.card,
          borderColor: active ? color : colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 10,
          paddingVertical: 8,
          gap: 6,
        }}
        className="flex-row items-center"
      >
        {active ? (
          <CheckSquare size={14} color={color} />
        ) : (
          <Square size={14} color={colors.subtleForeground} />
        )}
        <Icon size={13} color={active ? color : colors.mutedForeground} />
        <Text
          style={{
            color: active ? color : colors.foregroundSecondary,
            fontFamily: monoFont,
            fontSize: 11.5,
            fontWeight: active ? '700' : '500',
          }}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderSurveyField = (field) => {
    const value = surveyValues[field.name] ?? '';
    const isRevealed = Boolean(revealedSecrets[field.name]);

    return (
      <View key={field.name} className="mb-3">
        <View className="flex-row items-center justify-between mb-1">
          <Text
            style={{ color: colors.foreground }}
            className="text-xs font-semibold flex-1 pr-2"
          >
            {field.title}
          </Text>
          {field.required ? (
            <Text
              style={{
                color: colors.warning,
                fontFamily: monoFont,
                fontSize: 10,
                fontWeight: '700',
              }}
            >
              {t('runModal.surveyRequired')}
            </Text>
          ) : null}
        </View>
        {field.description ? (
          <Text
            style={{ color: colors.mutedForeground }}
            className="text-[11px] mb-1.5 leading-4"
          >
            {field.description}
          </Text>
        ) : null}

        {field.type === 'enum' && field.values.length > 0 ? (
          <View style={{ gap: 6 }} className="flex-row flex-wrap">
            {field.values.map((opt) => {
              const selected = value === opt.value;
              return (
                <TouchableOpacity
                  key={`${field.name}-${opt.value}`}
                  onPress={() =>
                    setSurveyValues((prev) => ({
                      ...prev,
                      [field.name]: selected && !field.required ? '' : opt.value,
                    }))
                  }
                  disabled={isSubmitting}
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: selected ? colors.primarySoftStrong : colors.background,
                    borderColor: selected ? colors.primary : colors.inputBorder,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 11,
                    paddingVertical: 6,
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
                    {opt.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <View
            style={{
              backgroundColor: colors.background,
              borderColor: colors.inputBorder,
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 9,
            }}
            className="flex-row items-center"
          >
            <TextInput
              value={value}
              onChangeText={(txt) =>
                setSurveyValues((prev) => ({ ...prev, [field.name]: txt }))
              }
              editable={!isSubmitting}
              placeholder={field.name}
              placeholderTextColor={colors.subtleForeground}
              keyboardType={field.type === 'integer' ? 'numeric' : 'default'}
              secureTextEntry={field.type === 'secret' && !isRevealed}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                color: colors.foreground,
                fontFamily: monoFont,
                fontSize: 12.5,
                padding: 0,
              }}
            />
            {field.type === 'secret' && (
              <TouchableOpacity
                onPress={() =>
                  setRevealedSecrets((prev) => ({
                    ...prev,
                    [field.name]: !prev[field.name],
                  }))
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {isRevealed ? (
                  <EyeOff size={16} color={colors.mutedForeground} />
                ) : (
                  <Eye size={16} color={colors.mutedForeground} />
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  const displayError = localError || error;
  const isRerun = Boolean(initialOverrides?.isRerun);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <Pressable
          onPress={onCancel}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            justifyContent: 'flex-end',
          }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.popover,
              borderTopColor: colors.border,
              borderLeftColor: colors.border,
              borderRightColor: colors.border,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              maxHeight: '90%',
            }}
          >
            {/* Drag Handle */}
            <View className="items-center pt-3 pb-1">
              <View
                style={{
                  width: 38,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                }}
              />
            </View>

            {/* Header */}
            <View
              style={{
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                paddingHorizontal: 20,
                paddingVertical: 12,
              }}
              className="flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 pr-3">
                <Terminal size={18} color={colors.primary} />
                <Text
                  style={{ color: colors.foreground, fontFamily: monoFont }}
                  className="text-base font-bold ml-2.5"
                >
                  {isRerun ? t('runModal.rerunTitle') : t('runModal.title')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={onCancel}
                disabled={isSubmitting}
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

            <ScrollView
              contentContainerStyle={{ padding: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Safety Notice */}
              <View
                style={{
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 12),
                  padding: 11,
                  gap: 10,
                }}
                className="flex-row items-start mb-4"
              >
                <ShieldAlert size={16} color={colors.warning} />
                <Text
                  style={{ color: colors.foregroundSecondary }}
                  className="flex-1 text-xs leading-4"
                >
                  {t('runModal.safetyNotice')}
                </Text>
              </View>

              {/* Target Summary */}
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 14),
                  padding: 13,
                  gap: 7,
                }}
                className="mb-4"
              >
                {projectName ? (
                  <View className="flex-row justify-between">
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-xs"
                    >
                      {t('runModal.projectLabel')}
                    </Text>
                    <Text
                      style={{ color: colors.foreground, fontFamily: monoFont }}
                      className="text-xs font-semibold"
                    >
                      {projectName}
                    </Text>
                  </View>
                ) : null}

                <View className="flex-row justify-between">
                  <Text
                    style={{ color: colors.mutedForeground }}
                    className="text-xs"
                  >
                    {t('runModal.templateLabel')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: colors.primary,
                      fontFamily: monoFont,
                      flexShrink: 1,
                      marginLeft: 12,
                    }}
                    className="text-xs font-bold text-right"
                  >
                    {template.name}
                  </Text>
                </View>

                {template.playbook ? (
                  <View className="flex-row justify-between">
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-xs"
                    >
                      {t('runModal.playbookLabel')}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: colors.foregroundSecondary,
                        fontFamily: monoFont,
                        flexShrink: 1,
                        marginLeft: 12,
                      }}
                      className="text-xs text-right"
                    >
                      {template.playbook}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Execution Options: Dry Run / Diff / Debug */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold uppercase tracking-wider mb-2"
                >
                  {t('runModal.optionsTitle')}
                </Text>
                <View style={{ gap: 8 }} className="flex-row flex-wrap">
                  {renderToggleChip({
                    active: dryRun,
                    label: t('runModal.dryRun'),
                    Icon: FlaskConical,
                    accentColor: colors.warning,
                    onPress: () => setDryRun((prev) => !prev),
                  })}
                  {renderToggleChip({
                    active: diff,
                    label: t('runModal.diff'),
                    Icon: GitCompare,
                    accentColor: colors.tag,
                    onPress: () => setDiff((prev) => !prev),
                  })}
                  {renderToggleChip({
                    active: debug,
                    label: t('runModal.debug'),
                    Icon: Bug,
                    accentColor: colors.destructive,
                    onPress: () => setDebug((prev) => !prev),
                  })}
                </View>
              </View>

              {/* Deploy Build Version Picker (only for deploy templates with build_template_id) */}
              {buildTemplateId && (buildTasks.length > 0 || loadingBuilds) ? (
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: Math.min(cardRadius, 14),
                    padding: 13,
                  }}
                  className="mb-4"
                >
                  <Text
                    style={{ color: colors.primary, fontFamily: monoFont }}
                    className="text-xs font-bold uppercase tracking-wider mb-2"
                  >
                    {t('runModal.buildVersionLabel')}
                  </Text>
                  {loadingBuilds ? (
                    <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>
                      {t('runModal.buildLoading')}
                    </Text>
                  ) : (
                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      <TouchableOpacity
                        onPress={() => setSelectedBuildTaskId(null)}
                        activeOpacity={0.75}
                        style={{
                          backgroundColor:
                            selectedBuildTaskId === null
                              ? colors.primarySoftStrong
                              : colors.background,
                          borderColor:
                            selectedBuildTaskId === null
                              ? colors.primary
                              : colors.inputBorder,
                          borderWidth: 1,
                          borderRadius: 999,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                        }}
                      >
                        <Text
                          style={{
                            color:
                              selectedBuildTaskId === null
                                ? colors.primary
                                : colors.foregroundSecondary,
                            fontFamily: monoFont,
                            fontSize: 11,
                            fontWeight: selectedBuildTaskId === null ? '700' : '500',
                          }}
                        >
                          {t('runModal.buildAutoLatest')}
                        </Text>
                      </TouchableOpacity>
                      {buildTasks.map((bt) => {
                        const selected = String(selectedBuildTaskId) === String(bt.id);
                        const label = bt.version
                          ? `${bt.version}`
                          : `#${bt.id}`;
                        const rel = formatRelativeTime(bt.created || bt.start, language);
                        return (
                          <TouchableOpacity
                            key={`build-${bt.id}`}
                            onPress={() => setSelectedBuildTaskId(bt.id)}
                            activeOpacity={0.75}
                            style={{
                              backgroundColor: selected
                                ? colors.primarySoftStrong
                                : colors.background,
                              borderColor: selected ? colors.primary : colors.inputBorder,
                              borderWidth: 1,
                              borderRadius: 999,
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                            }}
                          >
                            <Text
                              style={{
                                color: selected
                                  ? colors.primary
                                  : colors.foregroundSecondary,
                                fontFamily: monoFont,
                                fontSize: 11,
                                fontWeight: selected ? '700' : '500',
                              }}
                            >
                              {label}{rel ? ` · ${rel}` : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : null}

              {/* Dynamic Survey Variables */}
              {loadingTemplate ? (
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 12,
                    gap: 8,
                  }}
                  className="flex-row items-center mb-4"
                >
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text
                    style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                    className="text-xs"
                  >
                    {t('runModal.loadingTemplate')}
                  </Text>
                </View>
              ) : surveyVars.length > 0 ? (
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: Math.min(cardRadius, 14),
                    padding: 13,
                    paddingBottom: 2,
                  }}
                  className="mb-4"
                >
                  <Text
                    style={{ color: colors.primary, fontFamily: monoFont }}
                    className="text-xs font-bold uppercase tracking-wider mb-2.5"
                  >
                    {t('runModal.surveyTitle')}
                  </Text>
                  {surveyVars.map(renderSurveyField)}
                </View>
              ) : null}

              {/* Optional limit input */}
              <View className="mb-3">
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold uppercase tracking-wider mb-1.5"
                >
                  {t('runModal.limitLabel')}
                </Text>
                <TextInput
                  value={limit}
                  onChangeText={setLimit}
                  editable={!isSubmitting}
                  placeholder={t('runModal.limitPlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    backgroundColor: colors.background,
                    borderColor: colors.inputBorder,
                    borderWidth: 1,
                    borderRadius: 12,
                    color: colors.foreground,
                    fontFamily: monoFont,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    fontSize: 13,
                  }}
                />

                {(suggestedHosts.length > 0 || loadingHosts) && (
                  <View style={{ marginTop: 8 }}>
                    <Text
                      style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                      className="text-[10.5px] font-semibold mb-1.5"
                    >
                      {loadingHosts
                        ? t('runModal.limitLoadingHosts')
                        : t('runModal.limitQuickHosts')}
                    </Text>
                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      {(() => {
                        const selectedSet = new Set(parseTagList(limit));
                        return suggestedHosts.map((host) => {
                          const isSelected = selectedSet.has(host);
                          return (
                            <TouchableOpacity
                              key={`limit-chip-${host}`}
                              onPress={() =>
                                setLimit((prev) => toggleLimitHost(prev, host))
                              }
                              disabled={isSubmitting}
                              activeOpacity={0.75}
                              style={{
                                backgroundColor: isSelected
                                  ? colors.primarySoftStrong
                                  : colors.card,
                                borderColor: isSelected
                                  ? colors.primary
                                  : colors.border,
                                borderWidth: 1,
                                borderRadius: 999,
                                paddingHorizontal: 9,
                                paddingVertical: 4,
                              }}
                            >
                              <Text
                                style={{
                                  color: isSelected
                                    ? colors.primary
                                    : colors.foregroundSecondary,
                                  fontFamily: monoFont,
                                  fontSize: 10.5,
                                  fontWeight: isSelected ? '700' : '500',
                                }}
                              >
                                {host}
                              </Text>
                            </TouchableOpacity>
                          );
                        });
                      })()}
                    </View>
                  </View>
                )}
              </View>

              {/* Optional message input */}
              <View className="mb-3">
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold uppercase tracking-wider mb-1.5"
                >
                  {t('runModal.messageLabel')}
                </Text>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  editable={!isSubmitting}
                  placeholder={t('runModal.messagePlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    backgroundColor: colors.background,
                    borderColor: colors.inputBorder,
                    borderWidth: 1,
                    borderRadius: 12,
                    color: colors.foreground,
                    fontFamily: monoFont,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    fontSize: 13,
                  }}
                />
              </View>

              {/* Collapsible Advanced Tags section */}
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
                  onPress={() => setAdvancedOpen((prev) => !prev)}
                  activeOpacity={0.75}
                  className="flex-row items-center justify-between px-3.5 py-2.5"
                >
                  <Text
                    style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                    className="text-xs font-semibold"
                  >
                    {t('runModal.advancedToggle')}
                  </Text>
                  {advancedOpen ? (
                    <ChevronUp size={15} color={colors.mutedForeground} />
                  ) : (
                    <ChevronDown size={15} color={colors.mutedForeground} />
                  )}
                </TouchableOpacity>
                {advancedOpen && (
                  <View
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: colors.borderSubtle,
                      padding: 12,
                      gap: 10,
                    }}
                  >
                    <View>
                      <Text
                        style={{ color: colors.foregroundSecondary }}
                        className="text-[11px] font-semibold mb-1"
                      >
                        {t('runModal.tagsLabel')}
                      </Text>
                      <TextInput
                        value={tags}
                        onChangeText={setTags}
                        editable={!isSubmitting}
                        placeholder={t('runModal.tagsPlaceholder')}
                        placeholderTextColor={colors.subtleForeground}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={{
                          backgroundColor: colors.card,
                          borderColor: colors.inputBorder,
                          borderWidth: 1,
                          borderRadius: 10,
                          color: colors.foreground,
                          fontFamily: monoFont,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          fontSize: 12,
                        }}
                      />
                    </View>
                    <View>
                      <Text
                        style={{ color: colors.foregroundSecondary }}
                        className="text-[11px] font-semibold mb-1"
                      >
                        {t('runModal.skipTagsLabel')}
                      </Text>
                      <TextInput
                        value={skipTags}
                        onChangeText={setSkipTags}
                        editable={!isSubmitting}
                        placeholder={t('runModal.skipTagsPlaceholder')}
                        placeholderTextColor={colors.subtleForeground}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={{
                          backgroundColor: colors.card,
                          borderColor: colors.inputBorder,
                          borderWidth: 1,
                          borderRadius: 10,
                          color: colors.foreground,
                          fontFamily: monoFont,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          fontSize: 12,
                        }}
                      />
                    </View>
                  </View>
                )}
              </View>

              {/* Inline Error */}
              {displayError ? (
                <View
                  style={{
                    backgroundColor: 'rgba(229, 84, 84, 0.14)',
                    borderColor: 'rgba(229, 84, 84, 0.42)',
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 12,
                    gap: 8,
                  }}
                  className="flex-row items-start mb-4"
                >
                  <AlertCircle size={16} color={colors.destructive} />
                  <Text
                    style={{ color: colors.destructive }}
                    className="flex-1 text-xs leading-4"
                  >
                    {displayError}
                  </Text>
                </View>
              ) : null}

              {/* Action Buttons */}
              <View style={{ gap: 10 }} className="flex-row items-center">
                <TouchableOpacity
                  onPress={onCancel}
                  disabled={isSubmitting}
                  activeOpacity={0.75}
                  style={{
                    flex: 1,
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 14,
                    paddingVertical: 13,
                  }}
                  className="items-center justify-center"
                >
                  <Text
                    style={{ color: colors.foreground, fontFamily: monoFont }}
                    className="text-sm font-semibold"
                  >
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleConfirm}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                  style={{
                    flex: 1.4,
                    backgroundColor: colors.primary,
                    borderRadius: 14,
                    paddingVertical: 13,
                    gap: 8,
                  }}
                  className="flex-row items-center justify-center"
                >
                  {isSubmitting ? (
                    <>
                      <ActivityIndicator
                        size="small"
                        color={colors.primaryForeground}
                      />
                      <Text
                        style={{
                          color: colors.primaryForeground,
                          fontFamily: monoFont,
                        }}
                        className="text-sm font-bold"
                      >
                        {t('runModal.starting')}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Play
                        size={15}
                        color={colors.primaryForeground}
                        fill={colors.primaryForeground}
                      />
                      <Text
                        style={{
                          color: colors.primaryForeground,
                          fontFamily: monoFont,
                        }}
                        className="text-sm font-bold"
                      >
                        {t('runModal.confirmButton')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
