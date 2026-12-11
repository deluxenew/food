/** Queue API (кухонная очередь). */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { queueRepository } from '../../mock/repositories/queueRepository';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';

export const queueApi = {
  async list(tenantSlug: string, station?: KitchenStation): Promise<QueueItem[]> {
    if (isMockMode()) return queueRepository.list(tenantSlug, station);
    return apiFetch<QueueItem[]>('/queue', { tenantSlug, query: { station } });
  },

  async updateStatus(id: string, status: QueueItemStatus): Promise<QueueItem> {
    if (isMockMode()) return queueRepository.updateStatus(id, status);
    return apiFetch<QueueItem>(`/queue/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },
};