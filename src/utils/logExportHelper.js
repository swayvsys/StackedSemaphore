import { stripAnsi } from './ansiParser';

/**
 * Pure helper: builds a filesystem-safe `.log` filename for a Semaphore task.
 */
export function buildLogExportFilename(taskId, templateName = '') {
  const safeId = String(taskId ?? 'task').replace(/[^a-zA-Z0-9_-]/g, '');
  const slug = String(templateName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug
    ? `semaphore-task-${safeId}-${slug}.log`
    : `semaphore-task-${safeId}.log`;
}

/**
 * Pure helper: builds ANSI-stripped `.log` text with a compact metadata header.
 */
export function buildLogExportContent({
  task = {},
  templateName = '',
  outputLines = [],
} = {}) {
  const headerLines = [
    `StackedSemaphore Task Log`,
    `Task ID: #${task?.id ?? 'unknown'}`,
    templateName ? `Template: ${templateName}` : null,
    task?.status ? `Status: ${task.status}` : null,
    task?.limit ? `Limit: ${task.limit}` : null,
    task?.message ? `Message: ${task.message}` : null,
    task?.start || task?.created ? `Started: ${task.start || task.created}` : null,
    task?.end ? `Ended: ${task.end}` : null,
    `Exported: ${new Date().toISOString()}`,
    '='.repeat(60),
    '',
  ].filter((line) => line !== null);

  const bodyLines = (Array.isArray(outputLines) ? outputLines : []).map((entry) => {
    const raw = typeof entry === 'string' ? entry : entry?.output ?? '';
    return stripAnsi(raw);
  });

  return [...headerLines, ...bodyLines].join('\n');
}

/**
 * Writes the task output as a `.log` file to the local cache and opens the native Share/Save sheet.
 */
export async function exportTaskLogFile({
  task = {},
  templateName = '',
  outputLines = [],
} = {}) {
  const FileSystemLegacy = require('expo-file-system/legacy');
  const FileSystem =
    FileSystemLegacy && FileSystemLegacy.writeAsStringAsync
      ? FileSystemLegacy
      : require('expo-file-system');
  const Sharing = require('expo-sharing');

  const filename = buildLogExportFilename(task?.id, templateName);
  const content = buildLogExportContent({ task, templateName, outputLines });
  const cacheDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!cacheDir) {
    throw new Error('Local cache directory is not available.');
  }

  const fileUri = `${cacheDir}${cacheDir.endsWith('/') ? '' : '/'}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, content, {
    encoding: FileSystem.EncodingType?.UTF8 || 'utf8',
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }

  await Sharing.shareAsync(fileUri, {
    mimeType: 'text/plain',
    dialogTitle: filename,
    UTI: 'public.plain-text',
  });

  return { fileUri, filename, bytes: content.length };
}
