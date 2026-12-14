/** Доменный store уведомлений. */

import { defineStore } from 'pinia';
import { notificationsApi } from '../../services/api/endpoints/notifications';
import { isMockMode } from '../../services/mock/mockMode';
import type { AppNotification } from '../../types/domains/notifications';
import { logger } from '../../utils/logger';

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
      } catch (error) {
        // Нет сессии/прав — тихо оставляем список пустым, без unhandled rejection.
        logger.warn('[notifications] не удалось загрузить:', error);
        this.items = [];
      } finally {
        this.loading = false;
      }
    },

    async markRead(id: string): Promise<void> {
      // Real backend мутации не предоставляет — помечаем локально.
      if (!isMockMode()) {
        const index = this.items.findIndex((item) => item.id === id);
        const item = this.items[index];
        if (item) item.read = true;
        return;
      }
      const updated = await notificationsApi.markRead(id);
      const index = this.items.findIndex((item) => item.id === id);
      if (index >= 0) this.items[index] = updated;
    },

    async markAllRead(tenantSlug: string | null): Promise<void> {
      if (!isMockMode()) {
        for (const item of this.items) {
          item.read = true;
        }
        return;
      }
      await notificationsApi.markAllRead(tenantSlug);
      for (const item of this.items) {
        item.read = true;
      }
    },

    /** Сброс tenant-scoped состояния (при смене тенанта, N4). */
    reset(): void {
      this.items = [];
      this.loading = false;
    },
  },
});