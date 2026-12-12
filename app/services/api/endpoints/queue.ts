/**
 * Queue API (кухонная очередь).
 * Real: GET /tenant/queue + POST /tenant/queue/:orderId/advance|complete —
 * все операции возвращают полный список QueueEntry (стор заменяет items).
 */

import { apiFetch } from '../http';
import { mapQueueEntry } from '../mappers';
import type { BackendQueueEntry } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { queueRepository } from '../../mock/repositories/queueRepository';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';

export const queueApi = {
  async list(tenantSlug: string, station?: KitchenStation): Promise<QueueItem[]> {
    if (isMockMode()) return queueRepository.list(tenantSlug, station);
    const entries = await apiFetch<BackendQueueEntry[]>('/tenant/queue', { tenantSlug });
    const items = entries.map((entry) => mapQueueEntry(entry, tenantSlug));
    // Фильтр по станции — клиентски (backend отдаёт всю очередь).
    return station ? items.filter((item) => item.station === station) : items;
  },

  /** Mock-путь: точечное обновление одной позиции. */
  async updateStatus(id: string, status: QueueItemStatus): Promise<QueueItem> {
    if (isMockMode()) return queueRepository.updateStatus(id, status);
    throw new Error('Real-режим использует advance/complete по orderId');
  },

  /** Real: «Начать»/«Готов» — advance заказа, ответ — полная очередь. */
  async advance(tenantSlug: string, orderId: string): Promise<QueueItem[]> {
    const entries = await apiFetch<BackendQueueEntry[]>(`/tenant/queue/${encodeURIComponent(orderId)}/advance`, {
      tenantSlug,
      method: 'POST',
    });
    return entries.map((entry) => mapQueueEntry(entry, tenantSlug));
  },

  /** Real: «Выдан» — complete заказа, ответ — полная очередь. */
  async complete(tenantSlug: string, orderId: string): Promise<QueueItem[]> {
    const entries = await apiFetch<BackendQueueEntry[]>(`/tenant/queue/${encodeURIComponent(orderId)}/complete`, {
      tenantSlug,
      method: 'POST',
    });
    return entries.map((entry) => mapQueueEntry(entry, tenantSlug));
  },
};