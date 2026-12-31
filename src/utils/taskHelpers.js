import { stripAnsi } from './ansiParser';

export const ACTIVE_TASK_STATUSES = ['running', 'waiting', 'starting', 'stopping'];
export const TERMINAL_TASK_STATUSES = ['success', 'error', 'stopped', 'rejected'];

export function normalizeTaskStatus(status) {
  const clean = String(status || '').trim().toLowerCase();
  return clean || 'unknown';
}

export function isTaskActive(status) {
  return ACTIVE_TASK_STATUSES.includes(normalizeTaskStatus(status));
}

export function hasActiveTasks(tasks) {
  if (!Array.isArray(tasks)) return false;
  return tasks.some((task) => isTaskActive(task?.status));
}

export function filterTasks(tasks, filterKey = 'all') {
  if (!Array.isArray(tasks)) return [];
  if (filterKey === 'running') {
    return tasks.filter((task) => isTaskActive(task?.status));
  }
  if (filterKey === 'error') {
    return tasks.filter((task) => normalizeTaskStatus(task?.status) === 'error');
  }
  return tasks;
}

export function countTasksByFilter(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  let running = 0;
  let error = 0;
  for (const task of list) {
    const status = normalizeTaskStatus(task?.status);
    if (ACTIVE_TASK_STATUSES.includes(status)) {
      running += 1;
    } else if (status === 'error') {
      error += 1;
    }
  }
  return {
    all: list.length,
    running,
    error,
  };
}

export function resolveTemplateName(task, templatesById = {}) {
  if (!task) return '';
  if (task.tpl_alias && String(task.tpl_alias).trim()) {
    return String(task.tpl_alias).trim();
  }
  if (task.template_name && String(task.template_name).trim()) {
    return String(task.template_name).trim();
  }
  const tpl =
    templatesById && task.template_id !== undefined
      ? templatesById[String(task.template_id)] || templatesById[task.template_id]
      : null;
  if (tpl?.name && String(tpl.name).trim()) {
    return String(tpl.name).trim();
  }
  if (task.template_id !== undefined && task.template_id !== null) {
    return `Template #${task.template_id}`;
  }
  return task.id !== undefined ? `Task #${task.id}` : 'Task';
}

/**
 * Parses comma-separated Ansible tag string or array into trimmed non-empty tag array.
 */
export function parseTagList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || '').trim()).filter(Boolean);
  }
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Builds a map `{ [templateId]: latestTask }` sorted newest-first by task ID / created date.
 */
export function getLatestTaskByTemplate(tasks) {
  const map = {};
  if (!Array.isArray(tasks)) return map;

  for (const task of tasks) {
    if (!task || task.template_id === undefined || task.template_id === null) {
      continue;
    }
    const key = String(task.template_id);
    const prev = map[key];
    if (!prev) {
      map[key] = task;
      continue;
    }
    const prevTime = new Date(prev.created || prev.start || 0).getTime() || 0;
    const nextTime = new Date(task.created || task.start || 0).getTime() || 0;
    const prevId = Number(prev.id) || 0;
    const nextId = Number(task.id) || 0;
    if (nextId > prevId || (nextId === prevId && nextTime > prevTime)) {
      map[key] = task;
    }
  }
  return map;
}

/**
 * Detects tasks that were active in `prevTasks` and transitioned to a terminal state in `nextTasks`.
 */
export function detectFinishedTasks(prevTasks, nextTasks) {
  if (!Array.isArray(prevTasks) || !Array.isArray(nextTasks)) return [];
  const prevById = new Map();
  for (const task of prevTasks) {
    if (task && task.id !== undefined && isTaskActive(task.status)) {
      prevById.set(String(task.id), task);
    }
  }
  if (prevById.size === 0) return [];

  const finished = [];
  for (const task of nextTasks) {
    if (!task || task.id === undefined) continue;
    const key = String(task.id);
    if (!prevById.has(key)) continue;
    const status = normalizeTaskStatus(task.status);
    if (TERMINAL_TASK_STATUSES.includes(status)) {
      finished.push(task);
    }
  }
  return finished;
}

/**
 * Formats common cron macros and simple 5-field expressions in EN or DE.
 */
export function formatCronSummary(cronExpr, language = 'en') {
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

  // Daily at HH:MM
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    const hh = hour.padStart(2, '0');
    const mm = min.padStart(2, '0');
    return isDe ? `Täglich um ${hh}:${mm}` : `Daily at ${hh}:${mm}`;
  }

  // Weekly on single weekday at HH:MM
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && /^[0-7]$/.test(dow)) {
    const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const daysDe = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    const dayName = (isDe ? daysDe : daysEn)[Number(dow)];
    const hh = hour.padStart(2, '0');
    const mm = min.padStart(2, '0');
    return isDe ? `${dayName} um ${hh}:${mm}` : `${dayName} at ${hh}:${mm}`;
  }

  return raw;
}

/**
 * Extracts discovered hosts from Ansible task output lines.
 * Prefers PLAY RECAP lines with exact ok/changed/unreachable/failed counts,
 * falling back to `[hostname]` from task result lines when no recap is present.
 */
export function extractHostsFromTaskOutput(outputLines) {
  if (!Array.isArray(outputLines) || outputLines.length === 0) return [];

  const recapMap = new Map();
  const fallbackMap = new Map();
  let inRecap = false;

  const recapRegex =
    /^\s*([^\s:]+)\s*:\s*ok=(\d+)\s+changed=(\d+)\s+unreachable=(\d+)\s+failed=(\d+)/;
  const taskLineRegex =
    /^\s*(ok|changed|fatal|skipping|failed):\s*\[([^\]\s=]+)(?:\s*=>|\])/i;

  for (const entry of outputLines) {
    const raw = typeof entry === 'string' ? entry : entry?.output ?? '';
    const plain = stripAnsi(raw);
    if (!plain.trim()) continue;

    if (/^\s*PLAY RECAP\b/i.test(plain)) {
      inRecap = true;
      continue;
    }

    const recapMatch = recapRegex.exec(plain);
    if (recapMatch) {
      const host = recapMatch[1];
      const ok = Number(recapMatch[2]) || 0;
      const changed = Number(recapMatch[3]) || 0;
      const unreachable = Number(recapMatch[4]) || 0;
      const failed = Number(recapMatch[5]) || 0;
      const status =
        failed > 0 || unreachable > 0 ? 'error' : changed > 0 ? 'changed' : 'ok';
      recapMap.set(host, {
        host,
        ok,
        changed,
        unreachable,
        failed,
        status,
        source: 'recap',
      });
      continue;
    }

    if (!inRecap) {
      const lineMatch = taskLineRegex.exec(plain);
      if (lineMatch) {
        const keyword = lineMatch[1].toLowerCase();
        const host = lineMatch[2];
        const prev = fallbackMap.get(host);
        let status = prev?.status || 'ok';
        if (keyword === 'fatal' || keyword === 'failed') {
          status = 'error';
        } else if (keyword === 'changed' && status !== 'error') {
          status = 'changed';
        }
        fallbackMap.set(host, {
          host,
          ok: null,
          changed: null,
          unreachable: null,
          failed: null,
          status,
          source: 'line',
        });
      }
    }
  }

  const chosen = recapMap.size > 0 ? recapMap : fallbackMap;
  return Array.from(chosen.values()).sort((a, b) => a.host.localeCompare(b.host));
}

/**
 * Returns the newest task whose template references `inventoryId`.
 */
export function findLatestTaskForInventory(inventoryId, tasks = [], templates = []) {
  if (inventoryId === undefined || inventoryId === null) return null;
  if (!Array.isArray(tasks) || !Array.isArray(templates)) return null;

  const targetInvId = String(inventoryId);
  const matchingTemplateIds = new Set();
  for (const tpl of templates) {
    if (tpl && tpl.id !== undefined && String(tpl.inventory_id) === targetInvId) {
      matchingTemplateIds.add(String(tpl.id));
    }
  }
  if (matchingTemplateIds.size === 0) return null;

  let latest = null;
  for (const task of tasks) {
    if (!task || !matchingTemplateIds.has(String(task.template_id))) continue;
    if (!latest) {
      latest = task;
      continue;
    }
    const prevId = Number(latest.id) || 0;
    const nextId = Number(task.id) || 0;
    if (nextId > prevId) {
      latest = task;
    } else if (nextId === prevId) {
      const prevTime = new Date(latest.created || latest.start || 0).getTime() || 0;
      const nextTime = new Date(task.created || task.start || 0).getTime() || 0;
      if (nextTime > prevTime) latest = task;
    }
  }
  return latest;
}

/**
 * Extracts hosts and groups from static INI or YAML Ansible inventory text.
 * Skips comments and `:vars` / `:children` variable lines; caps at 40 entries.
 */
export function extractHostsFromStaticInventory(rawText, { maxEntries = 40 } = {}) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const found = new Set();
  const lines = text.split(/\r?\n/);

  let inVarsSection = false;
  let inYamlHostsBlock = false;
  let yamlHostsIndent = -1;
  let yamlHostEntryIndent = -1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) {
      continue;
    }

    // INI section header: [webservers] or [webservers:vars]
    const sectionMatch = /^\[([^\]]+)\]$/.exec(trimmed);
    if (sectionMatch) {
      inYamlHostsBlock = false;
      yamlHostEntryIndent = -1;
      const header = sectionMatch[1].trim();
      if (/:vars$/i.test(header) || /:children$/i.test(header)) {
        inVarsSection = true;
      } else {
        inVarsSection = false;
        if (header) found.add(header);
      }
      continue;
    }

    // YAML hosts: block detection
    const indent = rawLine.length - rawLine.trimStart().length;
    if (/^hosts\s*:\s*$/i.test(trimmed)) {
      inYamlHostsBlock = true;
      yamlHostsIndent = indent;
      yamlHostEntryIndent = -1;
      continue;
    }
    if (inYamlHostsBlock) {
      if (indent <= yamlHostsIndent) {
        inYamlHostsBlock = false;
        yamlHostEntryIndent = -1;
      } else {
        if (yamlHostEntryIndent === -1) {
          yamlHostEntryIndent = indent;
        }
        if (indent === yamlHostEntryIndent) {
          const yamlHostMatch = /^([a-zA-Z0-9._-]+)\s*:/.exec(trimmed);
          if (
            yamlHostMatch &&
            !['vars', 'children', 'hosts'].includes(yamlHostMatch[1].toLowerCase())
          ) {
            found.add(yamlHostMatch[1]);
          }
        }
        continue;
      }
    }

    // Skip INI :vars or key=value lines
    if (inVarsSection || trimmed.includes(':')) {
      continue;
    }

    const firstToken = trimmed.split(/\s+/)[0];
    if (firstToken && !firstToken.includes('=') && /^[a-zA-Z0-9._-]+$/.test(firstToken)) {
      found.add(firstToken);
    }

    if (found.size >= maxEntries) break;
  }

  return Array.from(found).slice(0, maxEntries).sort((a, b) => a.localeCompare(b));
}

/**
 * Toggles a host/group name inside a comma-separated Ansible `--limit` string.
 */
export function toggleLimitHost(currentLimit, host) {
  const target = String(host || '').trim();
  if (!target) return String(currentLimit || '').trim();

  const existing = parseTagList(currentLimit);
  const idx = existing.indexOf(target);
  if (idx >= 0) {
    existing.splice(idx, 1);
  } else {
    existing.push(target);
  }
  return existing.join(',');
}
