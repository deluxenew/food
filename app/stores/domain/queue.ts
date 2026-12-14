/** Доменный store кухонной очереди. */

import { defineStore } from 'pinia';
import { queueApi } from '../../services/api/endpoints/queue';
import { isMockMode } from '../../services/mock/mockMode';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../types/domains/queue';

interface QueueState {
  items: QueueItem[];
  station: KitchenStation | null;
  loading: boolean;
  error: string | null;
}

export const useQueueStore = defineStore('queue', {
  state: (): QueueState => ({
    items: [],
    station: null,
    loading: false,
    error: null,
  }),

  getters: {
    filteredItems: (state): QueueItem[] =>
      state.station ? state.items.filter((item) => item.station === state.station) : state.items,
  },

  actions: {
    async load(tenantSlug: string): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.items = await queueApi.list(tenantSlug, this.station ?? undefined);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'QUEUE_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async updateStatus(item: QueueItem, status: QueueItemStatus): Promise<void> {
      this.error = null;
      try {
        if (isMockMode()) {
          // Mock: точечное обновление позиции.
          const updated = await queueApi.updateStatus(item.id, status);
          const index = this.items.findIndex((entry) => entry.id === item.id);
          if (index >= 0) this.items[index] = updated;
          return;
        }
        // Real: backend-операции по orderId возвращают полную очередь.
        const orderId = item.orderId ?? item.id;
        this.items =
          status === 'served'
            ? await queueApi.complete(item.tenantSlug, orderId)
            : await queueApi.advance(item.tenantSlug, orderId);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'QUEUE_UPDATE_FAILED';
      }
    },

    setStation(station: KitchenStation | null): void {
      this.station = station;
    },

    /** Полный сброс tenant-scoped состояния (при смене тенанта, N4). */
    reset(): void {
      this.items = [];
      this.station = null;
      this.loading = false;
      this.error = null;
    },
  },
});