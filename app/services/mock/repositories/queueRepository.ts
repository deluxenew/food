/** Mock-репозиторий очереди кухни. */

import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';
import { queueItems } from '../data/queue';
import { MockNotFoundError, simulateLatency } from '../mockMode';

export const queueRepository = {
  async list(tenantSlug: string, station?: KitchenStation): Promise<QueueItem[]> {
    await simulateLatency(70);
    return queueItems
      .filter((item) => item.tenantSlug === tenantSlug)
      .filter((item) => (station ? item.station === station : true))
      .sort((a, b) => a.placedAt.localeCompare(b.placedAt));
  },

  async updateStatus(id: string, status: QueueItemStatus): Promise<QueueItem> {
    await simulateLatency();
    const item = queueItems.find((queueItem) => queueItem.id === id);
    if (!item) {
      throw new MockNotFoundError(`queue:${id}`);
    }
    item.status = status;
    if (status === 'ready') {
      item.readyAt = new Date().toISOString();
    }
    return { ...item };
  },
};