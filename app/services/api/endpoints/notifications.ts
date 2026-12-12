/**
 * Notifications API.
 * Real: GET /notifications?limit= — журнал уведомлений точки (staff-роль).
 * Мутации (markRead) backend не предоставляет — стор помечает локально.
 */

import { apiFetch } from '../http';
import { mapNotificationRow } from '../mappers';
import type { BackendNotificationRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { notificationRepository } from '../../mock/repositories/notificationRepository';
import type { AppNotification } from '../../../types/domains/notifications';

export const notificationsApi = {
  async list(tenantSlug: string | null): Promise<AppNotification[]> {
    if (isMockMode()) return notificationRepository.list(tenantSlug);
    const rows = await apiFetch<BackendNotificationRow[]>('/notifications', {
      tenantSlug: tenantSlug ?? undefined,
      query: { limit: 50 },
    });
    return rows.map((row) => mapNotificationRow(row));
  },

  async markRead(id: string): Promise<AppNotification> {
    if (isMockMode()) return notificationRepository.markRead(id);
    // Backend-мутации нет — вызывающий код в real-режиме не должен до сюда доходить.
    throw new Error('Отметка о прочтении доступна только в mock-режиме');
  },

  async markAllRead(tenantSlug: string | null): Promise<void> {
    if (isMockMode()) return notificationRepository.markAllRead(tenantSlug);
    throw new Error('Массовая отметка доступна только в mock-режиме');
  },
};