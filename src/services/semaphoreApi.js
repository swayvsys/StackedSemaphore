import { normalizeServerUrl, sanitizeToken } from './storage';
import { parseTagList } from '../utils/taskHelpers';

export class SemaphoreApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN', details = null } = {}) {
    super(message);
    this.name = 'SemaphoreApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function mapStatusToCode(status) {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status >= 500) return 'SERVER_ERROR';
  return 'HTTP_ERROR';
}

function extractErrorMessage(payload, status, fallback) {
  if (payload && typeof payload === 'object') {
    if (typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error.trim();
    }
    if (typeof payload.message === 'string' && payload.message.trim()) {
      return payload.message.trim();
    }
  }
  if (typeof payload === 'string' && payload.trim()) {
    return payload.trim().slice(0, 200);
  }
  if (status === 401) return 'Unauthorized (HTTP 401) — invalid API token.';
  if (status === 403) return 'Forbidden (HTTP 403) — access denied.';
  if (status === 404) return 'Endpoint or resource not found (HTTP 404).';
  if (status >= 500) return `Server error (HTTP ${status}).`;
  return fallback || `Request failed (HTTP ${status}).`;
}

/**
 * Core HTTP helper for Ansible Semaphore REST API using Bearer token auth.
 */
export async function requestSemaphore({
  serverUrl,
  apiToken,
  path,
  method = 'GET',
  body,
  timeoutMs = 12000,
  fetchImpl = fetch,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  const token = sanitizeToken(apiToken);

  if (!baseUrl) {
    throw new SemaphoreApiError('Server URL is required.', {
      code: 'MISSING_URL',
    });
  }
  if (!token) {
    throw new SemaphoreApiError('API token is required.', {
      code: 'MISSING_TOKEN',
    });
  }

  const endpoint = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };

  let serializedBody;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method,
      headers,
      body: serializedBody,
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new SemaphoreApiError(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`, {
        code: 'TIMEOUT',
      });
    }
    throw new SemaphoreApiError(
      err?.message || 'Network error — could not reach Semaphore server.',
      { code: 'NETWORK' }
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) {
    return null;
  }

  const rawText = await response.text();
  let parsed = null;
  if (rawText) {
    const contentType = response.headers?.get?.('content-type') || '';
    const looksJson =
      contentType.includes('application/json') ||
      rawText.trim().startsWith('{') ||
      rawText.trim().startsWith('[');
    if (looksJson) {
      try {
        parsed = JSON.parse(rawText);
      } catch (_err) {
        if (response.ok) {
          throw new SemaphoreApiError('Invalid JSON response from server.', {
            status: response.status,
            code: 'INVALID_RESPONSE',
          });
        }
        parsed = rawText;
      }
    } else {
      parsed = rawText;
    }
  }

  if (!response.ok) {
    throw new SemaphoreApiError(
      extractErrorMessage(parsed, response.status),
      {
        status: response.status,
        code: mapStatusToCode(response.status),
        details: parsed,
      }
    );
  }

  return parsed;
}

/**
 * GET /api/projects
 */
export async function fetchProjects({ serverUrl, apiToken, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: '/api/projects',
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * Connection test against GET /api/projects plus best-effort GET /api/info for version.
 */
export async function testConnection({ serverUrl, apiToken, fetchImpl } = {}) {
  try {
    const projects = await fetchProjects({ serverUrl, apiToken, fetchImpl });
    let serverVersion = '';
    try {
      const info = await requestSemaphore({
        serverUrl,
        apiToken,
        path: '/api/info',
        method: 'GET',
        timeoutMs: 5000,
        fetchImpl,
      });
      if (info && typeof info === 'object') {
        serverVersion = String(info.version || info.ansible || '').trim();
      }
    } catch (_err) {
      // Optional metadata endpoint; ignore failures
    }

    return {
      ok: true,
      projects,
      serverVersion,
      status: 200,
      error: null,
      code: null,
    };
  } catch (err) {
    return {
      ok: false,
      projects: [],
      serverVersion: '',
      status: err?.status || 0,
      error: err?.message || 'Could not connect to server.',
      code: err?.code || 'UNKNOWN',
    };
  }
}

/**
 * GET /api/project/{projectId}/tasks/last
 */
export async function fetchLastTasks({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/tasks/last`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * GET /api/project/{projectId}/templates
 */
export async function fetchTemplates({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/templates`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * GET /api/project/{projectId}/templates/{templateId}
 * Fetches full template details including survey_vars.
 */
export async function fetchTemplate({
  serverUrl,
  apiToken,
  projectId,
  templateId,
  fetchImpl,
} = {}) {
  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/templates/${encodeURIComponent(templateId)}`,
    method: 'GET',
    fetchImpl,
  });
}

/**
 * GET /api/project/{projectId}/templates/{templateId}/tasks
 * Returns null on HTTP 404 so callers can fall back to filtering cached tasks.
 */
export async function fetchTemplateTasks({
  serverUrl,
  apiToken,
  projectId,
  templateId,
  fetchImpl,
} = {}) {
  try {
    const data = await requestSemaphore({
      serverUrl,
      apiToken,
      path: `/api/project/${encodeURIComponent(projectId)}/templates/${encodeURIComponent(templateId)}/tasks`,
      method: 'GET',
      fetchImpl,
    });
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}

/**
 * GET /api/project/{projectId}/views
 */
export async function fetchViews({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/views`,
    method: 'GET',
    fetchImpl,
  });
  if (!Array.isArray(data)) return [];
  return [...data].sort((a, b) => (Number(a?.position) || 0) - (Number(b?.position) || 0));
}

/**
 * GET /api/project/{projectId}/schedules
 */
export async function fetchSchedules({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/schedules`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * Toggles a schedule's active flag.
 * Tries PUT .../schedules/{id}/active first, then falls back to full PUT .../schedules/{id} on 404/405.
 */
export async function setScheduleActive({
  serverUrl,
  apiToken,
  projectId,
  schedule,
  active,
  fetchImpl,
} = {}) {
  const scheduleId = schedule?.id;
  const nextActive = Boolean(active);
  const basePath = `/api/project/${encodeURIComponent(projectId)}/schedules/${encodeURIComponent(scheduleId)}`;

  try {
    return await requestSemaphore({
      serverUrl,
      apiToken,
      path: `${basePath}/active`,
      method: 'PUT',
      body: { active: nextActive },
      fetchImpl,
    });
  } catch (err) {
    if (err?.status === 404 || err?.status === 405) {
      return requestSemaphore({
        serverUrl,
        apiToken,
        path: basePath,
        method: 'PUT',
        body: {
          ...schedule,
          active: nextActive,
        },
        fetchImpl,
      });
    }
    throw err;
  }
}

/**
 * Updates an existing schedule (cron_format, name, active).
 * PUT /api/project/{projectId}/schedules/{scheduleId}
 */
export async function updateSchedule({
  serverUrl,
  apiToken,
  projectId,
  schedule,
  cronFormat,
  name,
  active,
  fetchImpl,
} = {}) {
  const scheduleId = schedule?.id;
  const payload = {
    ...schedule,
    id: Number(scheduleId),
    project_id: Number(projectId),
    cron_format: String(cronFormat ?? schedule?.cron_format ?? '').trim(),
    name: name !== undefined ? String(name).trim() : schedule?.name,
    active: active !== undefined ? Boolean(active) : Boolean(schedule?.active),
  };

  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/schedules/${encodeURIComponent(scheduleId)}`,
    method: 'PUT',
    body: payload,
    fetchImpl,
  });
}

/**
 * GET /api/project/{projectId}/inventory (read-only)
 */
export async function fetchInventories({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/inventory`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * GET /api/project/{projectId}/inventory/{inventoryId} (read-only)
 */
export async function fetchInventory({
  serverUrl,
  apiToken,
  projectId,
  inventoryId,
  fetchImpl,
} = {}) {
  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/inventory/${encodeURIComponent(inventoryId)}`,
    method: 'GET',
    fetchImpl,
  });
}

/**
 * GET /api/project/{projectId}/repositories (read-only)
 */
export async function fetchRepositories({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/repositories`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * GET /api/project/{projectId}/events (read-only project activity / audit log)
 */
export async function fetchProjectEvents({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/events`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * GET /api/project/{projectId}/environment (read-only)
 */
export async function fetchEnvironments({ serverUrl, apiToken, projectId, fetchImpl } = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/environment`,
    method: 'GET',
    fetchImpl,
  });
  return Array.isArray(data) ? data : [];
}

/**
 * POST /api/project/{projectId}/tasks
 */
export async function runTask({
  serverUrl,
  apiToken,
  projectId,
  templateId,
  limit = '',
  message = '',
  dryRun = false,
  diff = false,
  debug = false,
  tags = '',
  skipTags = '',
  environmentJson = '',
  buildTaskId = null,
  fetchImpl,
} = {}) {
  const payload = {
    template_id: Number(templateId),
    limit: String(limit || '').trim(),
    message: String(message || '').trim(),
    debug: Boolean(debug),
    dry_run: Boolean(dryRun),
    diff: Boolean(diff),
  };

  if (buildTaskId !== undefined && buildTaskId !== null && String(buildTaskId).trim() !== '') {
    payload.build_task_id = Number(buildTaskId);
  }

  const envStr = typeof environmentJson === 'string' ? environmentJson.trim() : '';
  if (envStr) {
    payload.environment = envStr;
  }

  const tagsArr = parseTagList(tags);
  const skipTagsArr = parseTagList(skipTags);
  if (tagsArr.length > 0 || skipTagsArr.length > 0) {
    payload.params = {};
    if (tagsArr.length > 0) payload.params.tags = tagsArr;
    if (skipTagsArr.length > 0) payload.params.skip_tags = skipTagsArr;
  }

  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/tasks`,
    method: 'POST',
    body: payload,
    fetchImpl,
  });
}

/**
 * GET /api/project/{projectId}/tasks/{taskId}
 */
export async function fetchTask({
  serverUrl,
  apiToken,
  projectId,
  taskId,
  fetchImpl,
} = {}) {
  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    method: 'GET',
    fetchImpl,
  });
}

/**
 * GET /api/project/{projectId}/tasks/{taskId}/output
 * Normalizes JSON array of { task_id, time, output } or raw text into [{ id, time, output }].
 * Always synthesizes a unique key per index because Semaphore emits id: 0 for every row.
 */
export async function fetchTaskOutput({
  serverUrl,
  apiToken,
  projectId,
  taskId,
  fetchImpl,
} = {}) {
  const data = await requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/output`,
    method: 'GET',
    fetchImpl,
  });

  if (Array.isArray(data)) {
    return data.map((entry, idx) => {
      if (typeof entry === 'string') {
        return { id: `${taskId}-${idx}`, time: '', output: entry };
      }
      return {
        id: `${taskId}-${idx}`,
        time: entry?.time || '',
        output: typeof entry?.output === 'string' ? entry.output : String(entry?.output ?? ''),
      };
    });
  }

  if (typeof data === 'string' && data.length > 0) {
    return data.split(/\r?\n/).map((line, idx) => ({
      id: `${taskId}-${idx}`,
      time: '',
      output: line,
    }));
  }

  return [];
}

/**
 * POST /api/project/{projectId}/tasks/{taskId}/stop
 */
export async function stopTask({
  serverUrl,
  apiToken,
  projectId,
  taskId,
  fetchImpl,
} = {}) {
  return requestSemaphore({
    serverUrl,
    apiToken,
    path: `/api/project/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/stop`,
    method: 'POST',
    fetchImpl,
  });
}
