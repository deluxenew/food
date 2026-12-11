/** Mock-репозиторий уведомлений. */

import type { AppNotification } from '../../../types/domains/notifications';
import { MockNotFoundError, simulateLatency } from '../mockMode';

const now = Date.now();
const minutes = (m: number) => new Date(now - m * 60_000).toISOString();

const notifications: AppNotification[] = [
  { id: 'nt-1', tenantSlug: 'demo-shaurma', title: 'Новый заказ #1042', body: 'Самовывоз, 470,00 ₽', type: 'order', read: false, createdAt: minutes(5) },
  { id: 'nt-2', tenantSlug: 'demo-shaurma', title: 'Заказ #1040 готов', body: 'Курьер ожидает на кассе', type: 'order', read: false, createdAt: minutes(2) },
  { id: 'nt-3', tenantSlug: 'demo-shaurma', title: 'Промо-кампания активна', body: 'Баннер «Комбо Сытное» collecting данные', type: 'promo', read: true, createdAt: minutes(120) },
  { id: 'nt-4', tenantSlug: null, title: 'Технические работы', body: 'Плановое обслуживание в ночь на воскресенье', type: 'system', read: false, createdAt: minutes(600) },
];

export const notificationRepository = {
  async list(tenantSlug: string | null): Promise<AppNotification[]> {
    await simulateLatency(50);
    return notifications
      .filter((notification) => notification.tenantSlug === null || notification.tenantSlug === tenantSlug)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async markRead(id: string): Promise<AppNotification> {
    await simulateLatency(30);
    const notification = notifications.find((item) => item.id === id);
    if (!notification) {
      throw new MockNotFoundError(`notification:${id}`);
    }
    notification.read = true;
    return { ...notification };
  },

  async markAllRead(tenantSlug: string | null): Promise<void> {
    await simulateLatency(30);
    for (const notification of notifications) {
      if (notification.tenantSlug === null || notification.tenantSlug === tenantSlug) {
        notification.read = true;
      }
    }
  },
};