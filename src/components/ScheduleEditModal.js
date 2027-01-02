import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
} from 'react-native';
import {
  CalendarClock,
  X,
  CheckCircle2,
  AlertCircle,
  Minus,
  Plus,
  Save,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import {
  CRON_PRESETS,
  validateCronExpression,
  parseCronForBuilder,
  buildCronFromBuilder,
  describeCronExpression,
} from '../utils/cronHelpers';

const MODE_OPTIONS = [
  { id: 'interval', labelKey: 'scheduleModal.modeInterval' },
  { id: 'daily', labelKey: 'scheduleModal.modeDaily' },
  { id: 'weekly', labelKey: 'scheduleModal.modeWeekly' },
  { id: 'monthly', labelKey: 'scheduleModal.modeMonthly' },
  { id: 'custom', labelKey: 'scheduleModal.modeCustom' },
];

const MINUTE_INTERVAL_CHOICES = [5, 10, 15, 30];
const HOUR_INTERVAL_CHOICES = [1, 2, 4, 6, 12];
const QUICK_HOURS = [0, 2, 3, 4, 6, 22];
const QUICK_MINUTES = [0, 15, 30, 45];
const QUICK_DAYS = [1, 10, 15, 28];

const WEEKDAYS_EN = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

const WEEKDAYS_DE = [
  { id: 1, label: 'Mo' },
  { id: 2, label: 'Di' },
  { id: 3, label: 'Mi' },
  { id: 4, label: 'Do' },
  { id: 5, label: 'Fr' },
  { id: 6, label: 'Sa' },
  { id: 0, label: 'So' },
];

export default function ScheduleEditModal(props) {
  const { visible, schedule = null } = props;
  if (!schedule) return null;

  return (
    <ScheduleEditModalInner
      key={`${visible ? 'open' : 'closed'}-${schedule.id ?? 'none'}-${schedule.cron_format ?? ''}`}
      {...props}
    />
  );
}

function ScheduleEditModalInner({
  visible,
  schedule,
  templateName = '',
  isSubmitting = false,
  error = null,
  onCancel,
  onSave,
}) {
  const { colors, monoFont, cardRadius } = useTheme();
  const { t, language } = useI18n();

  const initialCron = String(schedule?.cron_format || '0 3 * * *').trim();
  const initialBuilder = parseCronForBuilder(initialCron);

  const [name, setName] = useState(String(schedule?.name || ''));
  const [active, setActive] = useState(Boolean(schedule?.active));
  const [cronFormat, setCronFormat] = useState(initialCron);
  const [builder, setBuilder] = useState(initialBuilder);

  const validation = useMemo(() => validateCronExpression(cronFormat), [cronFormat]);
  const previewText = useMemo(
    () =>
      validation.valid
        ? describeCronExpression(cronFormat, language)
        : t('scheduleModal.invalidCron'),
    [validation.valid, cronFormat, language, t]
  );

  const weekdayList = language === 'de' ? WEEKDAYS_DE : WEEKDAYS_EN;

  const updateBuilder = (patch) => {
    setBuilder((prev) => {
      const next = { ...prev, ...patch };
      if (next.mode !== 'custom') {
        const nextCron = buildCronFromBuilder(next);
        setCronFormat(nextCron);
      }
      return next;
    });
  };

  const handleSelectMode = (nextMode) => {
    if (nextMode === 'custom') {
      setBuilder((prev) => ({ ...prev, mode: 'custom' }));
      return;
    }
    updateBuilder({ mode: nextMode });
  };

  const handleApplyPreset = (presetCron) => {
    setCronFormat(presetCron);
    setBuilder(parseCronForBuilder(presetCron));
  };

  const handleRawCronChange = (text) => {
    setCronFormat(text);
    const parsed = parseCronForBuilder(text);
    if (parsed.mode !== 'custom') {
      setBuilder(parsed);
    } else {
      setBuilder((prev) => ({ ...prev, mode: 'custom' }));
    }
  };

  const handleToggleWeekday = (dayId) => {
    const current = Array.isArray(builder.weekdays) ? builder.weekdays : [0];
    let next;
    if (current.includes(dayId)) {
      if (current.length <= 1) return; // keep at least one weekday selected
      next = current.filter((d) => d !== dayId);
    } else {
      next = [...current, dayId];
    }
    updateBuilder({ mode: 'weekly', weekdays: next });
  };

  const stepValue = (field, delta, min, max) => {
    const current = Number(builder[field]) || 0;
    let next = current + delta;
    if (next < min) next = max;
    if (next > max) next = min;
    updateBuilder({ [field]: next });
  };

  const handleSave = () => {
    if (isSubmitting || !validation.valid) return;
    onSave?.({
      schedule,
      name: name.trim(),
      active,
      cronFormat: cronFormat.trim(),
    });
  };

  const renderChip = ({ selected, label, onPress, compact = false }) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      disabled={isSubmitting}
      activeOpacity={0.75}
      style={{
        backgroundColor: selected ? colors.primarySoftStrong : colors.background,
        borderColor: selected ? colors.primary : colors.border,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: compact ? 10 : 12,
        paddingVertical: compact ? 5 : 6,
      }}
    >
      <Text
        style={{
          color: selected ? colors.primary : colors.foregroundSecondary,
          fontFamily: monoFont,
          fontSize: compact ? 11 : 11.5,
          fontWeight: selected ? '700' : '500',
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderStepper = ({ label, value, displayValue, onDec, onInc }) => (
    <View style={{ flex: 1 }}>
      <Text
        style={{ color: colors.mutedForeground }}
        className="text-[11px] font-semibold mb-1.5"
      >
        {label}
      </Text>
      <View
        style={{
          backgroundColor: colors.background,
          borderColor: colors.inputBorder,
          borderWidth: 1,
          borderRadius: 12,
          padding: 4,
        }}
        className="flex-row items-center justify-between"
      >
        <TouchableOpacity
          onPress={onDec}
          disabled={isSubmitting}
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="items-center justify-center"
        >
          <Minus size={14} color={colors.foreground} />
        </TouchableOpacity>
        <Text
          style={{
            color: colors.foreground,
            fontFamily: monoFont,
            fontSize: 16,
            fontWeight: '700',
          }}
        >
          {displayValue !== undefined ? displayValue : value}
        </Text>
        <TouchableOpacity
          onPress={onInc}
          disabled={isSubmitting}
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="items-center justify-center"
        >
          <Plus size={14} color={colors.foreground} />
        </TouchableOpacity>
      </View>
    </View>
  );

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
              maxHeight: '92%',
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
                <CalendarClock size={18} color={colors.primary} />
                <View className="ml-2.5 flex-1">
                  <Text
                    style={{ color: colors.foreground, fontFamily: monoFont }}
                    className="text-base font-bold"
                  >
                    {t('scheduleModal.title')}
                  </Text>
                  {templateName ? (
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.tag, fontFamily: monoFont }}
                      className="text-[11px]"
                    >
                      {templateName}
                    </Text>
                  ) : null}
                </View>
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
              {/* Live Preview Banner */}
              <View
                style={{
                  backgroundColor: validation.valid
                    ? colors.successSoft
                    : 'rgba(229, 84, 84, 0.14)',
                  borderColor: validation.valid
                    ? colors.successBorder
                    : 'rgba(229, 84, 84, 0.42)',
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 12),
                  padding: 12,
                  gap: 10,
                }}
                className="flex-row items-center mb-4"
              >
                {validation.valid ? (
                  <CheckCircle2 size={17} color={colors.success} />
                ) : (
                  <AlertCircle size={17} color={colors.destructive} />
                )}
                <View className="flex-1">
                  <Text
                    style={{
                      color: validation.valid ? colors.success : colors.destructive,
                      fontFamily: monoFont,
                      fontSize: 10,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t('scheduleModal.previewLabel')}
                  </Text>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: monoFont,
                      fontSize: 13,
                      fontWeight: '700',
                    }}
                    className="mt-0.5"
                  >
                    {previewText}
                  </Text>
                </View>
              </View>

              {/* Quick Presets */}
              <View className="mb-4">
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold uppercase tracking-wider mb-2"
                >
                  {t('scheduleModal.presetsTitle')}
                </Text>
                <View style={{ gap: 6 }} className="flex-row flex-wrap">
                  {CRON_PRESETS.map((preset) =>
                    renderChip({
                      selected: cronFormat.trim() === preset.cron,
                      label: t(preset.labelKey),
                      compact: true,
                      onPress: () => handleApplyPreset(preset.cron),
                    })
                  )}
                </View>
              </View>

              {/* Builder Card */}
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: Math.min(cardRadius, 16),
                  padding: 14,
                  marginBottom: 16,
                  gap: 12,
                }}
              >
                {/* Mode Selector */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {MODE_OPTIONS.map((opt) =>
                    renderChip({
                      selected: builder.mode === opt.id,
                      label: t(opt.labelKey),
                      compact: true,
                      onPress: () => handleSelectMode(opt.id),
                    })
                  )}
                </ScrollView>

                {/* Interval Mode */}
                {builder.mode === 'interval' && (
                  <View style={{ gap: 10 }}>
                    <View style={{ gap: 6 }} className="flex-row">
                      {renderChip({
                        selected: builder.intervalUnit === 'min',
                        label: t('scheduleModal.minutesUnit'),
                        onPress: () =>
                          updateBuilder({
                            intervalUnit: 'min',
                            intervalValue: MINUTE_INTERVAL_CHOICES.includes(builder.intervalValue)
                              ? builder.intervalValue
                              : 15,
                          }),
                      })}
                      {renderChip({
                        selected: builder.intervalUnit === 'hour',
                        label: t('scheduleModal.hoursUnit'),
                        onPress: () =>
                          updateBuilder({
                            intervalUnit: 'hour',
                            intervalValue: HOUR_INTERVAL_CHOICES.includes(builder.intervalValue)
                              ? builder.intervalValue
                              : 1,
                          }),
                      })}
                    </View>
                    <View>
                      <Text
                        style={{ color: colors.mutedForeground }}
                        className="text-[11px] font-semibold mb-1.5"
                      >
                        {t('scheduleModal.everyLabel')}
                      </Text>
                      <View style={{ gap: 6 }} className="flex-row flex-wrap">
                        {(builder.intervalUnit === 'hour'
                          ? HOUR_INTERVAL_CHOICES
                          : MINUTE_INTERVAL_CHOICES
                        ).map((val) =>
                          renderChip({
                            selected: Number(builder.intervalValue) === val,
                            label: `${val}${builder.intervalUnit === 'hour' ? 'h' : 'm'}`,
                            onPress: () => updateBuilder({ intervalValue: val }),
                          })
                        )}
                      </View>
                    </View>
                  </View>
                )}

                {/* Weekly Day-of-Week Selector */}
                {builder.mode === 'weekly' && (
                  <View>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] font-semibold mb-1.5"
                    >
                      {t('scheduleModal.weekdaysLabel')}
                    </Text>
                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      {weekdayList.map((day) =>
                        renderChip({
                          selected: (builder.weekdays || []).includes(day.id),
                          label: day.label,
                          compact: true,
                          onPress: () => handleToggleWeekday(day.id),
                        })
                      )}
                    </View>
                  </View>
                )}

                {/* Monthly Day Selector */}
                {builder.mode === 'monthly' && (
                  <View style={{ gap: 8 }}>
                    {renderStepper({
                      label: t('scheduleModal.dayOfMonthLabel'),
                      value: builder.dayOfMonth,
                      displayValue: `${builder.dayOfMonth}.`,
                      onDec: () => stepValue('dayOfMonth', -1, 1, 28),
                      onInc: () => stepValue('dayOfMonth', 1, 1, 28),
                    })}
                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      {QUICK_DAYS.map((d) =>
                        renderChip({
                          selected: Number(builder.dayOfMonth) === d,
                          label: `${d}.`,
                          compact: true,
                          onPress: () => updateBuilder({ dayOfMonth: d }),
                        })
                      )}
                    </View>
                  </View>
                )}

                {/* Time Picker (Daily / Weekly / Monthly) */}
                {(builder.mode === 'daily' ||
                  builder.mode === 'weekly' ||
                  builder.mode === 'monthly') && (
                  <View style={{ gap: 10 }}>
                    <View style={{ gap: 10 }} className="flex-row">
                      {renderStepper({
                        label: t('scheduleModal.hourLabel'),
                        value: builder.hour,
                        displayValue: String(builder.hour).padStart(2, '0'),
                        onDec: () => stepValue('hour', -1, 0, 23),
                        onInc: () => stepValue('hour', 1, 0, 23),
                      })}
                      {renderStepper({
                        label: t('scheduleModal.minuteLabel'),
                        value: builder.minute,
                        displayValue: String(builder.minute).padStart(2, '0'),
                        onDec: () => stepValue('minute', -5, 0, 59),
                        onInc: () => stepValue('minute', 5, 0, 59),
                      })}
                    </View>

                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      {QUICK_HOURS.map((h) =>
                        renderChip({
                          selected: Number(builder.hour) === h,
                          label: `${String(h).padStart(2, '0')}h`,
                          compact: true,
                          onPress: () => updateBuilder({ hour: h }),
                        })
                      )}
                    </View>
                    <View style={{ gap: 6 }} className="flex-row flex-wrap">
                      {QUICK_MINUTES.map((m) =>
                        renderChip({
                          selected: Number(builder.minute) === m,
                          label: `:${String(m).padStart(2, '0')}`,
                          compact: true,
                          onPress: () => updateBuilder({ minute: m }),
                        })
                      )}
                    </View>
                  </View>
                )}
              </View>

              {/* Raw Cron Expression Input */}
              <View className="mb-3.5">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text
                    style={{ color: colors.foreground }}
                    className="text-xs font-bold uppercase tracking-wider"
                  >
                    {t('scheduleModal.rawCronLabel')}
                  </Text>
                  <Text
                    style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                    className="text-[10px]"
                  >
                    {t('scheduleModal.rawCronLegend')}
                  </Text>
                </View>
                <TextInput
                  value={cronFormat}
                  onChangeText={handleRawCronChange}
                  editable={!isSubmitting}
                  placeholder="0 3 * * *"
                  placeholderTextColor={colors.subtleForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    backgroundColor: colors.background,
                    borderColor: validation.valid
                      ? colors.inputBorder
                      : colors.destructive,
                    borderWidth: 1,
                    borderRadius: 12,
                    color: colors.foreground,
                    fontFamily: monoFont,
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    fontSize: 14,
                    fontWeight: '700',
                  }}
                />
              </View>

              {/* Schedule Name Input */}
              <View className="mb-3.5">
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold uppercase tracking-wider mb-1.5"
                >
                  {t('scheduleModal.nameLabel')}
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  editable={!isSubmitting}
                  placeholder={t('scheduleModal.namePlaceholder')}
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

              {/* Active Switch */}
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  marginBottom: 16,
                }}
                className="flex-row items-center justify-between"
              >
                <Text
                  style={{ color: colors.foreground }}
                  className="text-xs font-bold"
                >
                  {t('scheduleModal.activeLabel')}
                </Text>
                <Switch
                  value={active}
                  disabled={isSubmitting}
                  onValueChange={setActive}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={active ? colors.foreground : colors.mutedForeground}
                />
              </View>

              {/* Inline Error */}
              {error ? (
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
                    {error}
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
                  onPress={handleSave}
                  disabled={isSubmitting || !validation.valid}
                  activeOpacity={0.85}
                  style={{
                    flex: 1.4,
                    backgroundColor: colors.primary,
                    borderRadius: 14,
                    paddingVertical: 13,
                    gap: 8,
                    opacity: !validation.valid ? 0.5 : 1,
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
                        {t('scheduleModal.saving')}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Save size={15} color={colors.primaryForeground} />
                      <Text
                        style={{
                          color: colors.primaryForeground,
                          fontFamily: monoFont,
                        }}
                        className="text-sm font-bold"
                      >
                        {t('scheduleModal.saveButton')}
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
