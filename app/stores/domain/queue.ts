/** Доменный store кухонной очереди. */

import { defineStore } from 'pinia';
import { queueApi } from '../../services/api/endpoints/queue';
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

    async updateStatus(id: string, status: QueueItemStatus): Promise<void> {
      const updated = await queueApi.updateStatus(id, status);
      const index = this.items.findIndex((item) => item.id === id);
      if (index >= 0) this.items[index] = updated;
    },

    setStation(station: KitchenStation | null): void {
      this.station = station;
    },
  },
});