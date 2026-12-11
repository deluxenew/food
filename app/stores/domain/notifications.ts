/** Доменный store уведомлений. */

import { defineStore } from 'pinia';
import { notificationsApi } from '../../services/api/endpoints/notifications';
import type { AppNotification } from '../../types/domains/notifications';

interface NotificationsState {
  items: AppNotification[];
  loading: boolean;
}

export const useNotificationsStore = defineStore('notifications', {
  state: (): NotificationsState => ({
    items: [],
    loading: false,
  }),

  getters: {
    unreadCount: (state): number => state.items.filter((item) => !item.read).length,
  },

  actions: {
    async load(tenantSlug: string | null): Promise<void> {
      this.loading = true;
      try {
        this.items = await notificationsApi.list(tenantSlug);
      } finally {
        this.loading = false;
      }
    },

    async markRead(id: string): Promise<void> {
      const updated = await notificationsApi.markRead(id);
      const index = this.items.findIndex((item) => item.id === id);
      if (index >= 0) this.items[index] = updated;
    },

    async markAllRead(tenantSlug: string | null): Promise<void> {
      await notificationsApi.markAllRead(tenantSlug);
      for (const item of this.items) {
        item.read = true;
      }
    },
  },
});