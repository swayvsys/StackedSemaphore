/**
 * Pure JS helpers for Ansible Semaphore cron schedules (`cron_format`).
 * Supports standard macros (@hourly, @daily, @weekly, @monthly, @yearly)
 * and 5-field cron expressions (minute hour day-of-month month day-of-week).
 */

export const CRON_MACROS = [
  '@hourly',
  '@daily',
  '@midnight',
  '@weekly',
  '@monthly',
  '@yearly',
  '@annually',
];

export const CRON_PRESETS = [
  { id: 'preset15m', cron: '*/15 * * * *', labelKey: 'scheduleModal.preset15m' },
  { id: 'presetHourly', cron: '0 * * * *', labelKey: 'scheduleModal.presetHourly' },
  { id: 'presetDaily3', cron: '0 3 * * *', labelKey: 'scheduleModal.presetDaily3' },
  { id: 'presetDaily4', cron: '0 4 * * *', labelKey: 'scheduleModal.presetDaily4' },
  { id: 'presetWeeklySun', cron: '0 3 * * 0', labelKey: 'scheduleModal.presetWeeklySun' },
  { id: 'presetMonthly1', cron: '0 3 1 * *', labelKey: 'scheduleModal.presetMonthly1' },
];

const FIELD_RANGES = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'dayOfMonth', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'dayOfWeek', min: 0, max: 7 },
];

function isValidCronAtom(atom, min, max) {
  if (!atom) return false;

  // */step
  const anyStepMatch = /^\*\/(\d+)$/.exec(atom);
  if (anyStepMatch) {
    const step = Number(anyStepMatch[1]);
    return step >= 1 && step <= max;
  }

  if (atom === '*') return true;

  // range or range/step: a-b or a-b/n
  const rangeMatch = /^(\d+)-(\d+)(?:\/(\d+))?$/.exec(atom);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const step = rangeMatch[3] !== undefined ? Number(rangeMatch[3]) : null;
    if (start < min || start > max || end < min || end > max || start > end) {
      return false;
    }
    if (step !== null && (step < 1 || step > max)) {
      return false;
    }
    return true;
  }

  // single number
  if (/^\d+$/.test(atom)) {
    const num = Number(atom);
    return num >= min && num <= max;
  }

  return false;
}

/**
 * Validates a Semaphore cron macro or 5-field cron expression.
 */
export function validateCronExpression(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) {
    return { valid: false, reason: 'EMPTY' };
  }

  if (CRON_MACROS.includes(cleaned.toLowerCase())) {
    return { valid: true, reason: null };
  }

  const parts = cleaned.split(/\s+/);
  if (parts.length !== 5) {
    return { valid: false, reason: 'FIELD_COUNT' };
  }

  for (let i = 0; i < 5; i += 1) {
    const { name, min, max } = FIELD_RANGES[i];
    const items = parts[i].split(',');
    if (items.length === 0 || items.some((item) => !isValidCronAtom(item, min, max))) {
      return { valid: false, reason: `INVALID_${name.toUpperCase()}` };
    }
  }

  return { valid: true, reason: null };
}

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function normalizeWeekdays(list) {
  const set = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 0 && n <= 7) {
      set.add(n === 7 ? 0 : n);
    }
  }
  const sorted = Array.from(set).sort((a, b) => a - b);
  return sorted.length > 0 ? sorted : [1];
}

/**
 * Parses a cron expression into visual builder state.
 */
export function parseCronForBuilder(cronExpr) {
  const defaults = {
    mode: 'daily',
    intervalUnit: 'min',
    intervalValue: 15,
    hour: 3,
    minute: 0,
    weekdays: [0],
    dayOfMonth: 1,
  };

  const raw = String(cronExpr || '').trim();
  if (!raw) return defaults;

  const lower = raw.toLowerCase();
  if (lower === '@hourly') {
    return { ...defaults, mode: 'interval', intervalUnit: 'hour', intervalValue: 1, minute: 0 };
  }
  if (lower === '@daily' || lower === '@midnight') {
    return { ...defaults, mode: 'daily', hour: 0, minute: 0 };
  }
  if (lower === '@weekly') {
    return { ...defaults, mode: 'weekly', hour: 0, minute: 0, weekdays: [0] };
  }
  if (lower === '@monthly') {
    return { ...defaults, mode: 'monthly', hour: 0, minute: 0, dayOfMonth: 1 };
  }
  if (lower === '@yearly' || lower === '@annually') {
    return { ...defaults, mode: 'custom' };
  }

  const parts = raw.split(/\s+/);
  if (parts.length !== 5) {
    return { ...defaults, mode: 'custom' };
  }
  const [min, hour, dom, mon, dow] = parts;

  // Every N minutes: */N * * * *
  const everyMin = /^\*\/(\d+)$/.exec(min);
  if (everyMin && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return {
      ...defaults,
      mode: 'interval',
      intervalUnit: 'min',
      intervalValue: clampInt(everyMin[1], 1, 59, 15),
    };
  }

  // Every hour at minute 0: 0 * * * *
  if (min === '0' && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return {
      ...defaults,
      mode: 'interval',
      intervalUnit: 'hour',
      intervalValue: 1,
      minute: 0,
    };
  }

  // Every N hours: 0 */N * * * or M */N * * *
  const everyHour = /^\*\/(\d+)$/.exec(hour);
  if (/^\d+$/.test(min) && everyHour && dom === '*' && mon === '*' && dow === '*') {
    return {
      ...defaults,
      mode: 'interval',
      intervalUnit: 'hour',
      intervalValue: clampInt(everyHour[1], 1, 23, 1),
      minute: clampInt(min, 0, 59, 0),
    };
  }

  // Daily: M H * * *
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    return {
      ...defaults,
      mode: 'daily',
      minute: clampInt(min, 0, 59, 0),
      hour: clampInt(hour, 0, 23, 3),
    };
  }

  // Weekly: M H * * D[,D...]
  if (
    /^\d+$/.test(min) &&
    /^\d+$/.test(hour) &&
    dom === '*' &&
    mon === '*' &&
    /^[0-7](?:,[0-7])*$/.test(dow)
  ) {
    return {
      ...defaults,
      mode: 'weekly',
      minute: clampInt(min, 0, 59, 0),
      hour: clampInt(hour, 0, 23, 3),
      weekdays: normalizeWeekdays(dow.split(',').map(Number)),
    };
  }

  // Monthly: M H D * *
  if (
    /^\d+$/.test(min) &&
    /^\d+$/.test(hour) &&
    /^\d+$/.test(dom) &&
    mon === '*' &&
    dow === '*'
  ) {
    return {
      ...defaults,
      mode: 'monthly',
      minute: clampInt(min, 0, 59, 0),
      hour: clampInt(hour, 0, 23, 3),
      dayOfMonth: clampInt(dom, 1, 31, 1),
    };
  }

  return { ...defaults, mode: 'custom' };
}

/**
 * Builds a clean 5-field cron string from visual builder state.
 */
export function buildCronFromBuilder(state = {}) {
  const mode = state.mode || 'daily';
  const minute = clampInt(state.minute, 0, 59, 0);
  const hour = clampInt(state.hour, 0, 23, 3);
  const dayOfMonth = clampInt(state.dayOfMonth, 1, 31, 1);

  if (mode === 'interval') {
    if (state.intervalUnit === 'hour') {
      const hours = clampInt(state.intervalValue, 1, 23, 1);
      return hours === 1 ? `${minute} * * * *` : `${minute} */${hours} * * *`;
    }
    const mins = clampInt(state.intervalValue, 1, 59, 15);
    return `*/${mins} * * * *`;
  }

  if (mode === 'daily') {
    return `${minute} ${hour} * * *`;
  }

  if (mode === 'weekly') {
    const days = normalizeWeekdays(state.weekdays);
    return `${minute} ${hour} * * ${days.join(',')}`;
  }

  if (mode === 'monthly') {
    return `${minute} ${hour} ${dayOfMonth} * *`;
  }

  return String(state.rawCron || '').trim();
}

/**
 * Human-readable EN/DE summary for common cron macros and 5-field expressions.
 */
export function describeCronExpression(cronExpr, language = 'en') {
  const raw = String(cronExpr || '').trim();
  if (!raw) return '—';
  const isDe = language === 'de';

  const lower = raw.toLowerCase();
  if (lower === '@hourly') return isDe ? 'Stündlich' : 'Hourly';
  if (lower === '@daily' || lower === '@midnight') return isDe ? 'Täglich' : 'Daily';
  if (lower === '@weekly') return isDe ? 'Wöchentlich' : 'Weekly';
  if (lower === '@monthly') return isDe ? 'Monatlich' : 'Monthly';
  if (lower === '@yearly' || lower === '@annually') return isDe ? 'Jährlich' : 'Yearly';

  const parts = raw.split(/\s+/);
  if (parts.length !== 5) return raw;
  const [min, hour, dom, mon, dow] = parts;

  // Every N minutes: */N * * * *
  const everyMinMatch = /^\*\/(\d+)$/.exec(min);
  if (everyMinMatch && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return isDe ? `Alle ${everyMinMatch[1]} Min.` : `Every ${everyMinMatch[1]} min`;
  }

  // Every hour at minute M: M * * * *
  if (/^\d+$/.test(min) && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    if (min === '0') return isDe ? 'Stündlich' : 'Hourly';
    const mm = min.padStart(2, '0');
    return isDe ? `Stündlich um :${mm}` : `Hourly at :${mm}`;
  }

  // Every N hours: M */N * * *
  const everyHourMatch = /^\*\/(\d+)$/.exec(hour);
  if (/^\d+$/.test(min) && everyHourMatch && dom === '*' && mon === '*' && dow === '*') {
    const n = everyHourMatch[1];
    if (n === '1') return isDe ? 'Stündlich' : 'Hourly';
    return isDe ? `Alle ${n} Std.` : `Every ${n} hours`;
  }

  // Daily at HH:MM
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    const hh = hour.padStart(2, '0');
    const mm = min.padStart(2, '0');
    return isDe ? `Täglich um ${hh}:${mm}` : `Daily at ${hh}:${mm}`;
  }

  // Weekly on one or more weekdays at HH:MM
  if (
    /^\d+$/.test(min) &&
    /^\d+$/.test(hour) &&
    dom === '*' &&
    mon === '*' &&
    /^[0-7](?:,[0-7])*$/.test(dow)
  ) {
    const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const daysDe = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
    const names = normalizeWeekdays(dow.split(',').map(Number)).map(
      (d) => (isDe ? daysDe : daysEn)[d]
    );
    const hh = hour.padStart(2, '0');
    const mm = min.padStart(2, '0');
    return isDe ? `${names.join(', ')} um ${hh}:${mm}` : `${names.join(', ')} at ${hh}:${mm}`;
  }

  // Monthly on day D at HH:MM
  if (
    /^\d+$/.test(min) &&
    /^\d+$/.test(hour) &&
    /^\d+$/.test(dom) &&
    mon === '*' &&
    dow === '*'
  ) {
    const hh = hour.padStart(2, '0');
    const mm = min.padStart(2, '0');
    return isDe
      ? `Monatlich am ${Number(dom)}. um ${hh}:${mm}`
      : `Monthly on day ${Number(dom)} at ${hh}:${mm}`;
  }

  return raw;
}
