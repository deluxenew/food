/** Уведомления: загрузка, markRead + placeholder для push-разрешения. */

import { useNotificationsStore } from '../stores/domain/notifications';

/** Placeholder: реальный push появится вместе с backend (VAPID-ключи и т.п.). */
export async function requestPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (import.meta.server || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  return Notification.requestPermission();
}

export function useNotifications() {
  const store = useNotificationsStore();

  return {
    store,
    items: computed(() => store.items),
    unreadCount: computed(() => store.unreadCount),
    load: (tenantSlug: string | null) => store.load(tenantSlug),
    markRead: (id: string) => store.markRead(id),
    markAllRead: (tenantSlug: string | null) => store.markAllRead(tenantSlug),
    requestPushPermission,
  };
}