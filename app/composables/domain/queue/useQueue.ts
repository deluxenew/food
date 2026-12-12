/** Кухонная очередь. */

import { useQueueStore } from '../../../stores/domain/queue';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';

export function useQueue(tenantSlug: string) {
  const store = useQueueStore();

  async function load(station?: KitchenStation): Promise<QueueItem[]> {
    if (station !== undefined) store.setStation(station);
    await store.load(tenantSlug);
    return store.items;
  }

  function moveStatus(item: QueueItem, status: QueueItemStatus): Promise<void> {
    // Полная позиция нужна store: real-режим маршрутизирует по item.orderId.
    return store.updateStatus(item, status);
  }

  return {
    store,
    items: computed(() => store.filteredItems),
    allItems: computed(() => store.items),
    station: computed(() => store.station),
    loading: computed(() => store.loading),
    load,
    setStation: store.setStation,
    markPreparing: (item: QueueItem) => moveStatus(item, 'preparing'),
    markReady: (item: QueueItem) => moveStatus(item, 'ready'),
    markServed: (item: QueueItem) => moveStatus(item, 'served'),
  };
}