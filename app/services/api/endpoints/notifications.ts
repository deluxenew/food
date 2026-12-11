/** Notifications API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { notificationRepository } from '../../mock/repositories/notificationRepository';
import type { AppNotification } from '../../../types/domains/notifications';

export const notificationsApi = {
  async list(tenantSlug: string | null): Promise<AppNotification[]> {
    if (isMockMode()) return notificationRepository.list(tenantSlug);
    return apiFetch<AppNotification[]>('/notifications', { query: { tenantSlug: tenantSlug ?? undefined } });
  },

  async markRead(id: string): Promise<AppNotification> {
    if (isMockMode()) return notificationRepository.markRead(id);
    return apiFetch<AppNotification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
  },

  async markAllRead(tenantSlug: string | null): Promise<void> {
    if (isMockMode()) return notificationRepository.markAllRead(tenantSlug);
    await apiFetch('/notifications/read-all', { method: 'POST', body: { tenantSlug } });
  },
};