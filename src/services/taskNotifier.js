import { PermissionsAndroid, Platform } from 'react-native';
import TaskNotifier from '../../modules/task-notifier';

export const POST_NOTIFICATIONS_PERMISSION =
  'android.permission.POST_NOTIFICATIONS';

export function isNativeTaskNotifierAvailable({
  nativeModule = TaskNotifier,
  platformOs = Platform.OS,
} = {}) {
  return platformOs === 'android' && Boolean(nativeModule);
}

export async function hasNotificationPermission({
  nativeModule = TaskNotifier,
  platformOs = Platform.OS,
} = {}) {
  if (!isNativeTaskNotifierAvailable({ nativeModule, platformOs })) {
    return false;
  }
  try {
    return Boolean(await nativeModule.hasNotificationPermission());
  } catch (_err) {
    return false;
  }
}

export async function requestNotificationPermission({
  nativeModule = TaskNotifier,
  platformOs = Platform.OS,
  platformVersion = Platform.Version,
  permissionsAndroid = PermissionsAndroid,
} = {}) {
  if (!isNativeTaskNotifierAvailable({ nativeModule, platformOs })) {
    return false;
  }
  try {
    if (await nativeModule.hasNotificationPermission()) {
      return true;
    }
    if (Number(platformVersion) >= 33 && permissionsAndroid?.request) {
      await permissionsAndroid.request(POST_NOTIFICATIONS_PERMISSION);
    }
    return Boolean(await nativeModule.hasNotificationPermission());
  } catch (_err) {
    return false;
  }
}

export async function sendTaskCompletionNotification({
  taskId,
  title,
  body,
  isError = false,
  nativeModule = TaskNotifier,
  platformOs = Platform.OS,
} = {}) {
  if (!isNativeTaskNotifierAvailable({ nativeModule, platformOs })) {
    return { ok: false, reason: 'UNAVAILABLE' };
  }
  try {
    return await nativeModule.notifyTaskStatus(
      Number(taskId) || 1,
      String(title || 'StackedSemaphore'),
      String(body || ''),
      Boolean(isError)
    );
  } catch (err) {
    return {
      ok: false,
      reason: 'NOTIFY_FAILED',
      message: err?.message || '',
    };
  }
}
