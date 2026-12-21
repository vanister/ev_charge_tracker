import { success, failure } from '../../shared/resultUtils';
import type { Result } from '../../shared/result-types';

// Requires both Notification API and service worker — SW is needed for
// registration.showNotification() and notificationclick handling
export function isNotificationSupported(): boolean {
  return 'Notification' in window && 'serviceWorker' in navigator;
}

export function getNotificationPermission(): NotificationPermission | null {
  if (!isNotificationSupported()) {
    return null;
  }

  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<Result<NotificationPermission>> {
  if (!isNotificationSupported()) {
    return failure('Notifications are not supported on this device');
  }

  try {
    const permission = await Notification.requestPermission();
    const result = success(permission);

    return result;
  } catch {
    const result = failure('Failed to request notification permission');

    return result;
  }
}

export async function showBackupReminderNotification(): Promise<Result<void>> {
  if (!isNotificationSupported()) {
    return failure('Notifications are not supported');
  }

  if (Notification.permission !== 'granted') {
    return failure('Notification permission not granted');
  }

  try {
    const registration = await navigator.serviceWorker.ready;

    await registration.showNotification('Backup Reminder', {
      body: 'Time to back up your data',
      icon: '/icons/icon-192x192.png',
      tag: 'backup-reminder',
      data: { url: '/settings#backup-restore' },
      requireInteraction: true
    });

    const result = success();

    return result;
  } catch {
    const result = failure('Failed to show notification');

    return result;
  }
}
