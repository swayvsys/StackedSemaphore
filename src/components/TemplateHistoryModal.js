import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import {
  X,
  Play,
  FileCode2,
  Clock,
  Timer,
  ChevronRight,
  Target,
} from 'lucide-react-native';
import StatusBadge from './StatusBadge';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchTemplateTasks } from '../services/semaphoreApi';
import { formatRelativeTime, formatDuration } from '../utils/formatDate';
import { isTaskActive } from '../utils/taskHelpers';

export default function TemplateHistoryModal(props) {
  const { visible, template = null } = props;
  if (!template) return null;
  return (
    <TemplateHistoryModalInner
      key={`${visible ? 'open' : 'closed'}-${template.id ?? 'none'}`}
      {...props}
    />
  );
}

function TemplateHistoryModalInner({
  visible,
  template,
  serverUrl,
  apiToken,
  projectId,
  cachedTasks = [],
  onClose,
  onSelectTask,
  onPressRun,
}) {
  const { colors, monoFont, cardRadius } = useTheme();
  const { t, language } = useI18n();
  const [runs, setRuns] = useState([]);
  const [isLoading, setIsLoading] = useState(visible);

  useEffect(() => {
    if (!visible || !template?.id || !projectId) return undefined;
    let active = true;

    const fallbackRuns = (Array.isArray(cachedTasks) ? cachedTasks : [])
      .filter((item) => String(item?.template_id) === String(template.id))
      .slice(0, 12);

    fetchTemplateTasks({
      serverUrl,
      apiToken,
      projectId,
      templateId: template.id,
    })
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res)) {
          setRuns(res.slice(0, 12));
        } else {
          setRuns(fallbackRuns);
        }
      })
      .catch(() => {
        if (active) setRuns(fallbackRuns);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible, template?.id, serverUrl, apiToken, projectId, cachedTasks]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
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
            maxHeight: '82%',
          }}
        >
          {/* Handle */}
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
            className="flex-row items-start justify-between"
          >
            <View className="flex-1 pr-3">
              <Text
                numberOfLines={2}
                style={{ color: colors.foreground, fontFamily: monoFont }}
                className="text-base font-bold"
              >
                {template.name}
              </Text>
              {template.playbook ? (
                <View style={{ gap: 5 }} className="flex-row items-center mt-1">
                  <FileCode2 size={12} color={colors.tag} />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: colors.tag,
                      fontFamily: monoFont,
                      fontSize: 11,
                    }}
                    className="flex-1"
                  >
                    {template.playbook}
                  </Text>
                </View>
              ) : null}
              <Text
                style={{ color: colors.mutedForeground }}
                className="text-[11px] mt-1"
              >
                {t('templates.historySubtitle')}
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

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 20 }}>
            {template.description ? (
              <Text
                style={{ color: colors.foregroundSecondary }}
                className="text-xs leading-5 mb-3"
              >
                {template.description}
              </Text>
            ) : null}

            {isLoading ? (
              <View className="py-10 items-center justify-center">
                <ActivityIndicator size="small" color={colors.primary} />
                <Text
                  style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                  className="text-xs mt-2.5"
                >
                  {t('common.loading')}
                </Text>
              </View>
            ) : runs.length === 0 ? (
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 14),
                  paddingVertical: 28,
                  paddingHorizontal: 16,
                }}
                className="items-center"
              >
                <Text
                  style={{ color: colors.mutedForeground }}
                  className="text-xs text-center"
                >
                  {t('templates.historyEmpty')}
                </Text>
              </View>
            ) : (
              runs.map((run, idx) => {
                const active = isTaskActive(run.status);
                const runtime = formatDuration(
                  run.start || run.created,
                  active ? null : run.end
                );
                const relTime = formatRelativeTime(
                  run.created || run.start,
                  language
                );
                return (
                  <TouchableOpacity
                    key={`hist-${run.id}-${idx}`}
                    onPress={() => {
                      onClose?.();
                      onSelectTask?.({
                        ...run,
                        tpl_alias: run.tpl_alias || template.name,
                        template_id: run.template_id ?? template.id,
                      });
                    }}
                    activeOpacity={0.76}
                    style={{
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      borderWidth: 1,
                      borderRadius: Math.min(cardRadius, 14),
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      marginBottom: idx < runs.length - 1 ? 8 : 0,
                    }}
                    className="flex-row items-center justify-between"
                  >
                    <View className="flex-1 pr-2">
                      <View
                        style={{ gap: 8 }}
                        className="flex-row items-center mb-1"
                      >
                        <Text
                          style={{
                            color: colors.foreground,
                            fontFamily: monoFont,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          #{run.id}
                        </Text>
                        <StatusBadge status={run.status} compact />
                      </View>

                      <View style={{ gap: 12 }} className="flex-row items-center">
                        <View style={{ gap: 4 }} className="flex-row items-center">
                          <Clock size={11} color={colors.mutedForeground} />
                          <Text
                            style={{
                              color: colors.mutedForeground,
                              fontFamily: monoFont,
                              fontSize: 10.5,
                            }}
                          >
                            {relTime || '—'}
                          </Text>
                        </View>
                        <View style={{ gap: 4 }} className="flex-row items-center">
                          <Timer size={11} color={colors.mutedForeground} />
                          <Text
                            style={{
                              color: colors.mutedForeground,
                              fontFamily: monoFont,
                              fontSize: 10.5,
                            }}
                          >
                            {runtime}
                          </Text>
                        </View>
                      </View>

                      {run.limit ? (
                        <View
                          style={{ gap: 4, marginTop: 4 }}
                          className="flex-row items-center"
                        >
                          <Target size={10} color={colors.tag} />
                          <Text
                            numberOfLines={1}
                            style={{
                              color: colors.tag,
                              fontFamily: monoFont,
                              fontSize: 10,
                            }}
                          >
                            {run.limit}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <ChevronRight size={15} color={colors.subtleForeground} />
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Footer Run button */}
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: colors.border,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <TouchableOpacity
              onPress={() => {
                onClose?.();
                onPressRun?.(template);
              }}
              activeOpacity={0.85}
              style={{
                backgroundColor: colors.primary,
                borderRadius: 14,
                paddingVertical: 13,
                gap: 8,
              }}
              className="flex-row items-center justify-center"
            >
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
                {t('templates.runButton')}
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
