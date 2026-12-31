import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  BackHandler,
  Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  ChevronLeft,
  AlertTriangle,
  ArrowDownToLine,
  Copy,
  Check,
  Share2,
  Square,
  Timer,
  Radio,
  Target,
  MessageSquare,
  Search,
  X,
  RotateCcw,
  ChevronDown,
  WrapText,
  FileDown,
} from 'lucide-react-native';
import StatusBadge from '../components/StatusBadge';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { ANSI_COLORS } from '../theme/colors';
import {
  fetchTask,
  fetchTaskOutput,
  stopTask,
} from '../services/semaphoreApi';
import {
  parseAnsiLine,
  stripAnsi,
  isErrorOrWarningLine,
} from '../utils/ansiParser';
import { exportTaskLogFile } from '../utils/logExportHelper';
import { isTaskActive, resolveTemplateName } from '../utils/taskHelpers';
import { formatDuration, formatLogTime } from '../utils/formatDate';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export default function TaskLogScreen({
  serverUrl,
  apiToken,
  projectId,
  initialTask,
  templatesById = {},
  pollIntervalSeconds = 1.5,
  onBack,
  onTaskUpdated,
  onRerunTask,
}) {
  const { colors, monoFont } = useTheme();
  const { t } = useI18n();

  const [task, setTask] = useState(initialTask);
  const [outputLines, setOutputLines] = useState([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [pollError, setPollError] = useState(null);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [wrapLines, setWrapLines] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const listRef = useRef(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const copiedTimerRef = useRef(null);
  const finalFetchDoneRef = useRef(false);
  const userDraggingRef = useRef(false);

  const taskId = task?.id ?? initialTask?.id;
  const active = isTaskActive(task?.status);
  const templateName = resolveTemplateName(task || initialTask, templatesById);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  // Android hardware back button support
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack?.();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  // Tick runtime clock every second while running
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  const pollOnce = useCallback(async () => {
    if (!projectId || taskId === undefined || taskId === null || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    try {
      const [linesRes, taskRes] = await Promise.allSettled([
        fetchTaskOutput({ serverUrl, apiToken, projectId, taskId }),
        fetchTask({ serverUrl, apiToken, projectId, taskId }),
      ]);

      if (!mountedRef.current) return;

      if (linesRes.status === 'fulfilled') {
        setOutputLines(Array.isArray(linesRes.value) ? linesRes.value : []);
        setPollError(null);
      } else {
        setPollError(linesRes.reason?.message || 'Error');
      }

      if (taskRes.status === 'fulfilled' && taskRes.value) {
        setTask((prev) => ({ ...(prev || {}), ...taskRes.value }));
        onTaskUpdated?.(taskRes.value);
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsInitialLoading(false);
      }
    }
  }, [serverUrl, apiToken, projectId, taskId, onTaskUpdated]);

  // Initial fetch on mount
  useEffect(() => {
    finalFetchDoneRef.current = false;
    pollOnce();
  }, [pollOnce]);

  // Poll at configured interval while task is active; do one final fetch once it finishes
  useEffect(() => {
    if (!active) {
      if (!isInitialLoading && !finalFetchDoneRef.current) {
        finalFetchDoneRef.current = true;
        pollOnce();
      }
      return undefined;
    }

    const intervalMs = Math.max(1000, Number(pollIntervalSeconds || 1.5) * 1000);
    const timer = setInterval(() => {
      pollOnce();
    }, intervalMs);

    return () => clearInterval(timer);
  }, [active, isInitialLoading, pollOnce, pollIntervalSeconds]);

  const parsedLines = useMemo(() => {
    return outputLines.map((entry, idx) => {
      const parsed = parseAnsiLine(entry?.output || '');
      return {
        key: `line-${taskId}-${idx}`,
        time: formatLogTime(entry?.time),
        raw: entry?.output || '',
        isAlert: isErrorOrWarningLine(entry?.output || ''),
        ...parsed,
      };
    });
  }, [outputLines, taskId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleLines = useMemo(() => {
    return parsedLines.filter((line) => {
      if (errorsOnly && !line.isAlert) return false;
      if (normalizedQuery && !line.plainText.toLowerCase().includes(normalizedQuery)) {
        return false;
      }
      return true;
    });
  }, [parsedLines, errorsOnly, normalizedQuery]);

  // Auto-scroll to bottom when new lines stream in
  useEffect(() => {
    if (
      autoScroll &&
      !errorsOnly &&
      !normalizedQuery &&
      visibleLines.length > 0 &&
      listRef.current
    ) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToEnd?.({ animated: true });
      }, 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [visibleLines.length, autoScroll, errorsOnly, normalizedQuery]);

  const handleScroll = useCallback(
    (event) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const distanceFromBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      const isFarFromBottom = distanceFromBottom > 80;
      setShowJumpToBottom(isFarFromBottom);
      if (userDraggingRef.current && isFarFromBottom && autoScroll) {
        setAutoScroll(false);
      }
    },
    [autoScroll]
  );

  const handleJumpToBottom = useCallback(() => {
    setAutoScroll(true);
    setShowJumpToBottom(false);
    listRef.current?.scrollToEnd?.({ animated: true });
  }, []);

  const plainLogText = useMemo(() => {
    return outputLines.map((entry) => stripAnsi(entry?.output || '')).join('\n');
  }, [outputLines]);

  const handleCopyLog = async () => {
    try {
      await Clipboard.setStringAsync(plainLogText || '');
      setCopied(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 2000);
    } catch (_err) {
      Alert.alert(t('common.error'), t('logs.copyError'));
    }
  };

  const handleShareLog = async () => {
    try {
      const header = t('logs.shareHeader', {
        name: templateName,
        id: taskId,
        status: task?.status || 'unknown',
      });
      await Share.share({
        title: t('logs.shareTitle', { id: taskId }),
        message: `${header}\n${'='.repeat(48)}\n${plainLogText}`,
      });
    } catch (_err) {
      // User dismissed share sheet
    }
  };

  const handleExportLogFile = async () => {
    if (isExporting || outputLines.length === 0) return;
    setIsExporting(true);
    try {
      await exportTaskLogFile({
        task: task || initialTask,
        templateName,
        outputLines,
      });
    } catch (err) {
      Alert.alert(
        t('common.error'),
        err?.message || t('logs.exportError')
      );
    } finally {
      if (mountedRef.current) setIsExporting(false);
    }
  };

  const handleStopPress = () => {
    if (isStopping || !active) return;
    Alert.alert(
      t('logs.stopConfirmTitle'),
      t('logs.stopConfirmBody', { id: taskId, name: templateName }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('logs.stopButton'),
          style: 'destructive',
          onPress: async () => {
            setIsStopping(true);
            try {
              await stopTask({ serverUrl, apiToken, projectId, taskId });
              await pollOnce();
            } catch (err) {
              Alert.alert(
                t('logs.stopErrorTitle'),
                err?.message || t('common.error')
              );
            } finally {
              if (mountedRef.current) setIsStopping(false);
            }
          },
        },
      ]
    );
  };

  const renderLogRow = ({ item }) => {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          paddingHorizontal: 10,
          paddingVertical: 1.5,
          backgroundColor:
            item.severity === 'error'
              ? 'rgba(229, 84, 84, 0.11)'
              : item.severity === 'warning'
              ? 'rgba(251, 191, 36, 0.08)'
              : 'transparent',
        }}
      >
        {item.time ? (
          <Text
            style={{
              fontFamily: MONO_FONT,
              fontSize: 10,
              color: colors.subtleForeground,
              marginRight: 8,
              lineHeight: 16,
              minWidth: 50,
            }}
          >
            {item.time}
          </Text>
        ) : null}

        <Text
          selectable
          numberOfLines={wrapLines ? undefined : 1}
          style={{
            flex: wrapLines ? 1 : undefined,
            fontFamily: MONO_FONT,
            fontSize: 11.5,
            lineHeight: 16.5,
            color: colors.foregroundSecondary,
          }}
        >
          {item.segments.map((seg, segIdx) => {
            const segColor =
              (seg.colorKey && ANSI_COLORS[seg.colorKey]) ||
              colors.foregroundSecondary;
            return (
              <Text
                key={`${item.key}-${segIdx}`}
                style={{
                  color: segColor,
                  fontWeight: seg.bold ? '700' : '400',
                  opacity: seg.dim ? 0.72 : 1,
                }}
              >
                {seg.text}
              </Text>
            );
          })}
        </Text>
      </View>
    );
  };

  const runtime = formatDuration(
    task?.start || task?.created,
    active ? null : task?.end,
    nowMs
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View
        style={{
          backgroundColor: colors.sidebar,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      >
        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={onBack}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              marginRight: 10,
            }}
            className="items-center justify-center"
          >
            <ChevronLeft size={18} color={colors.foreground} />
          </TouchableOpacity>

          <View className="flex-1 pr-2">
            <Text
              numberOfLines={1}
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-sm font-bold"
            >
              {templateName}
            </Text>
            <View style={{ gap: 8, marginTop: 3 }} className="flex-row items-center">
              <Text
                style={{
                  color: colors.mutedForeground,
                  fontFamily: MONO_FONT,
                  fontSize: 11,
                }}
              >
                {t('logs.title', { id: taskId })}
              </Text>
              <View style={{ gap: 3 }} className="flex-row items-center">
                <Timer size={11} color={active ? colors.warning : colors.mutedForeground} />
                <Text
                  style={{
                    color: active ? colors.warning : colors.mutedForeground,
                    fontFamily: MONO_FONT,
                    fontSize: 11,
                  }}
                >
                  {runtime}
                </Text>
              </View>
            </View>
          </View>

          <StatusBadge status={task?.status} compact />
        </View>

        {/* Optional limit/message metadata strip */}
        {(task?.limit || task?.message) ? (
          <View
            style={{
              marginTop: 8,
              paddingTop: 8,
              borderTopWidth: 1,
              borderTopColor: colors.borderSubtle,
              gap: 4,
            }}
          >
            {task?.limit ? (
              <View style={{ gap: 5 }} className="flex-row items-center">
                <Target size={11} color={colors.tag} />
                <Text
                  numberOfLines={1}
                  style={{ color: colors.tag, fontFamily: MONO_FONT, fontSize: 11 }}
                  className="flex-1"
                >
                  {t('dashboard.limitLabel', { value: task.limit })}
                </Text>
              </View>
            ) : null}
            {task?.message ? (
              <View style={{ gap: 5 }} className="flex-row items-center">
                <MessageSquare size={11} color={colors.mutedForeground} />
                <Text
                  numberOfLines={1}
                  style={{ color: colors.mutedForeground, fontSize: 11 }}
                  className="flex-1"
                >
                  {task.message}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Action Toolbar */}
      <View
        style={{
          backgroundColor: colors.card,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          paddingHorizontal: 10,
          paddingVertical: 8,
          gap: 6,
        }}
        className="flex-row items-center justify-between flex-wrap"
      >
        <View style={{ gap: 6 }} className="flex-row items-center flex-wrap">
          {/* Quick-Filter: Errors / Warnings */}
          <TouchableOpacity
            onPress={() => setErrorsOnly((prev) => !prev)}
            activeOpacity={0.75}
            style={{
              backgroundColor: errorsOnly ? colors.warningSoft : colors.background,
              borderColor: errorsOnly ? colors.warningBorder : colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
              gap: 4,
            }}
            className="flex-row items-center"
          >
            <AlertTriangle
              size={13}
              color={errorsOnly ? colors.warning : colors.mutedForeground}
            />
            <Text
              style={{
                color: errorsOnly ? colors.warning : colors.foregroundSecondary,
                fontFamily: MONO_FONT,
                fontSize: 10.5,
                fontWeight: errorsOnly ? '700' : '500',
              }}
            >
              {t('logs.filterErrors')}
            </Text>
          </TouchableOpacity>

          {/* Search toggle */}
          <TouchableOpacity
            onPress={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
            activeOpacity={0.75}
            style={{
              backgroundColor: searchOpen ? colors.primarySoft : colors.background,
              borderColor: searchOpen ? colors.primaryBorder : colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
            }}
            className="items-center justify-center"
          >
            <Search
              size={13}
              color={searchOpen ? colors.primary : colors.mutedForeground}
            />
          </TouchableOpacity>

          {/* Line Wrap Toggle */}
          <TouchableOpacity
            onPress={() => setWrapLines((prev) => !prev)}
            activeOpacity={0.75}
            style={{
              backgroundColor: !wrapLines ? colors.primarySoft : colors.background,
              borderColor: !wrapLines ? colors.primaryBorder : colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
            }}
            accessibilityLabel={wrapLines ? t('logs.wrapOn') : t('logs.wrapOff')}
            className="items-center justify-center"
          >
            <WrapText
              size={13}
              color={!wrapLines ? colors.primary : colors.mutedForeground}
            />
          </TouchableOpacity>

          {/* Auto-Scroll Toggle */}
          <TouchableOpacity
            onPress={() => setAutoScroll((prev) => !prev)}
            activeOpacity={0.75}
            style={{
              backgroundColor: autoScroll ? colors.primarySoft : colors.background,
              borderColor: autoScroll ? colors.primaryBorder : colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
              gap: 4,
            }}
            className="flex-row items-center"
          >
            <ArrowDownToLine
              size={13}
              color={autoScroll ? colors.primary : colors.mutedForeground}
            />
            <Text
              style={{
                color: autoScroll ? colors.primary : colors.foregroundSecondary,
                fontFamily: MONO_FONT,
                fontSize: 10.5,
                fontWeight: autoScroll ? '700' : '500',
              }}
            >
              {t('logs.autoScroll')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ gap: 6 }} className="flex-row items-center">
          {/* Copy */}
          <TouchableOpacity
            onPress={handleCopyLog}
            disabled={outputLines.length === 0}
            activeOpacity={0.75}
            style={{
              backgroundColor: copied ? colors.successSoft : colors.background,
              borderColor: copied ? colors.successBorder : colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
              gap: 4,
              opacity: outputLines.length === 0 ? 0.5 : 1,
            }}
            className="flex-row items-center"
          >
            {copied ? (
              <Check size={13} color={colors.success} />
            ) : (
              <Copy size={13} color={colors.foregroundSecondary} />
            )}
            <Text
              style={{
                color: copied ? colors.success : colors.foregroundSecondary,
                fontFamily: MONO_FONT,
                fontSize: 10.5,
              }}
            >
              {copied ? t('common.copied') : t('common.copy')}
            </Text>
          </TouchableOpacity>

          {/* Share */}
          <TouchableOpacity
            onPress={handleShareLog}
            disabled={outputLines.length === 0}
            activeOpacity={0.75}
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
              opacity: outputLines.length === 0 ? 0.5 : 1,
            }}
            accessibilityLabel={t('common.share')}
            className="items-center justify-center"
          >
            <Share2 size={13} color={colors.foregroundSecondary} />
          </TouchableOpacity>

          {/* Export as .log file */}
          <TouchableOpacity
            onPress={handleExportLogFile}
            disabled={outputLines.length === 0 || isExporting}
            activeOpacity={0.75}
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 6,
              gap: 3,
              opacity: outputLines.length === 0 ? 0.5 : 1,
            }}
            className="flex-row items-center"
          >
            {isExporting ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <FileDown size={13} color={colors.foregroundSecondary} />
            )}
            <Text
              style={{
                color: colors.foregroundSecondary,
                fontFamily: MONO_FONT,
                fontSize: 10.5,
              }}
            >
              {t('logs.exportLog')}
            </Text>
          </TouchableOpacity>

          {/* Re-Run (when task finished) */}
          {!active && onRerunTask && (
            <TouchableOpacity
              onPress={() => onRerunTask(task || initialTask)}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
                borderWidth: 1,
                borderRadius: 8,
                paddingHorizontal: 9,
                paddingVertical: 6,
                gap: 4,
              }}
              className="flex-row items-center"
            >
              <RotateCcw size={12} color={colors.primary} />
              <Text
                style={{
                  color: colors.primary,
                  fontFamily: MONO_FONT,
                  fontSize: 10.5,
                  fontWeight: '700',
                }}
              >
                {t('logs.rerunButton')}
              </Text>
            </TouchableOpacity>
          )}

          {/* Stop Button (only while running/active) */}
          {active && (
            <TouchableOpacity
              onPress={handleStopPress}
              disabled={isStopping}
              activeOpacity={0.8}
              style={{
                backgroundColor: 'rgba(229, 84, 84, 0.16)',
                borderColor: 'rgba(229, 84, 84, 0.5)',
                borderWidth: 1,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
                gap: 5,
              }}
              className="flex-row items-center"
            >
              {isStopping ? (
                <ActivityIndicator size="small" color={colors.destructive} />
              ) : (
                <Square
                  size={11}
                  color={colors.destructive}
                  fill={colors.destructive}
                />
              )}
              <Text
                style={{
                  color: colors.destructive,
                  fontFamily: MONO_FONT,
                  fontSize: 10.5,
                  fontWeight: '700',
                }}
              >
                {isStopping ? t('logs.stopping') : t('logs.stopButton')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Expandable Log Search Bar */}
      {searchOpen && (
        <View
          style={{
            backgroundColor: colors.sidebar,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.inputBorder,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
            className="flex-row items-center"
          >
            <Search size={13} color={colors.subtleForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('logs.searchPlaceholder')}
              placeholderTextColor={colors.subtleForeground}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              style={{
                flex: 1,
                color: colors.foreground,
                fontFamily: MONO_FONT,
                fontSize: 12,
                marginLeft: 7,
                padding: 0,
              }}
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={14} color={colors.mutedForeground} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      )}

      {/* Status Strip */}
      <View
        style={{
          backgroundColor: colors.sidebar,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
          paddingHorizontal: 12,
          paddingVertical: 5,
        }}
        className="flex-row items-center justify-between"
      >
        <View style={{ gap: 6 }} className="flex-row items-center">
          <Radio
            size={11}
            color={active ? colors.success : colors.subtleForeground}
          />
          <Text
            style={{
              color: active ? colors.success : colors.mutedForeground,
              fontFamily: MONO_FONT,
              fontSize: 10,
              fontWeight: '700',
            }}
          >
            {active
              ? t('logs.livePollingSec', { seconds: pollIntervalSeconds })
              : t('logs.finished')}
          </Text>
        </View>
        <Text
          style={{
            color: colors.mutedForeground,
            fontFamily: MONO_FONT,
            fontSize: 10,
          }}
        >
          {t('logs.lineCount', {
            shown: visibleLines.length,
            total: parsedLines.length,
          })}
        </Text>
      </View>

      {pollError ? (
        <View
          style={{
            backgroundColor: colors.warningSoft,
            borderBottomWidth: 1,
            borderBottomColor: colors.warningBorder,
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}
        >
          <Text
            style={{ color: colors.warning, fontFamily: MONO_FONT, fontSize: 10.5 }}
            numberOfLines={2}
          >
            {t('logs.pollError', { error: pollError })}
          </Text>
        </View>
      ) : null}

      {/* Monospace Log Output Canvas */}
      <View style={{ flex: 1, backgroundColor: colors.background, position: 'relative' }}>
        {isInitialLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color={colors.primary} />
            <Text
              style={{
                color: colors.mutedForeground,
                fontFamily: MONO_FONT,
                fontSize: 12,
              }}
              className="mt-3"
            >
              {t('logs.emptyOutput')}
            </Text>
          </View>
        ) : wrapLines ? (
          <FlatList
            ref={listRef}
            data={visibleLines}
            keyExtractor={(item) => item.key}
            renderItem={renderLogRow}
            onScroll={handleScroll}
            onScrollBeginDrag={() => {
              userDraggingRef.current = true;
            }}
            onScrollEndDrag={() => {
              userDraggingRef.current = false;
            }}
            scrollEventThrottle={100}
            contentContainerStyle={{
              paddingVertical: 10,
              paddingBottom: 56,
              flexGrow: visibleLines.length === 0 ? 1 : undefined,
            }}
            initialNumToRender={40}
            maxToRenderPerBatch={60}
            windowSize={11}
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center px-8">
                <Text
                  style={{
                    color: colors.mutedForeground,
                    fontFamily: MONO_FONT,
                    fontSize: 12,
                  }}
                  className="text-center leading-5"
                >
                  {normalizedQuery && parsedLines.length > 0
                    ? t('logs.searchEmpty', { query: searchQuery.trim() })
                    : errorsOnly && parsedLines.length > 0
                    ? t('logs.emptyFiltered')
                    : active
                    ? t('logs.emptyOutput')
                    : t('logs.emptyFinished')}
                </Text>
              </View>
            }
          />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            contentContainerStyle={{ minWidth: '100%' }}
          >
            <FlatList
              ref={listRef}
              data={visibleLines}
              keyExtractor={(item) => item.key}
              renderItem={renderLogRow}
              onScroll={handleScroll}
              onScrollBeginDrag={() => {
                userDraggingRef.current = true;
              }}
              onScrollEndDrag={() => {
                userDraggingRef.current = false;
              }}
              scrollEventThrottle={100}
              contentContainerStyle={{
                paddingVertical: 10,
                paddingBottom: 56,
                paddingRight: 20,
                flexGrow: visibleLines.length === 0 ? 1 : undefined,
              }}
              initialNumToRender={40}
              maxToRenderPerBatch={60}
              windowSize={11}
              ListEmptyComponent={
                <View className="flex-1 items-center justify-center px-8">
                  <Text
                    style={{
                      color: colors.mutedForeground,
                      fontFamily: MONO_FONT,
                      fontSize: 12,
                    }}
                    className="text-center leading-5"
                  >
                    {normalizedQuery && parsedLines.length > 0
                      ? t('logs.searchEmpty', { query: searchQuery.trim() })
                      : errorsOnly && parsedLines.length > 0
                      ? t('logs.emptyFiltered')
                      : active
                      ? t('logs.emptyOutput')
                      : t('logs.emptyFinished')}
                  </Text>
                </View>
              }
            />
          </ScrollView>
        )}

        {/* Floating Jump-to-Bottom Pill */}
        {showJumpToBottom && visibleLines.length > 0 && (
          <TouchableOpacity
            onPress={handleJumpToBottom}
            activeOpacity={0.85}
            style={{
              position: 'absolute',
              right: 14,
              bottom: 14,
              backgroundColor: colors.primary,
              borderRadius: 999,
              paddingHorizontal: 13,
              paddingVertical: 8,
              gap: 5,
            }}
            className="flex-row items-center"
          >
            <ChevronDown size={14} color={colors.primaryForeground} />
            <Text
              style={{
                color: colors.primaryForeground,
                fontFamily: MONO_FONT,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              {t('logs.jumpToBottom')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
