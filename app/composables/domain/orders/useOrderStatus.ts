/** Метаданные статусов заказов + переходы. */

import { toValue, type MaybeRefOrGetter } from 'vue';
import { useOrdersStore } from '../../../stores/domain/orders';
import type { OrderStatus } from '../../../types/domains/orders';
import type { BadgeTone } from '../../../types/common';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  created: { label: 'Создан', tone: 'neutral' },
  accepted: { label: 'Принят', tone: 'info' },
  cooking: { label: 'Готовится', tone: 'warning' },
  ready: { label: 'Готов', tone: 'success' },
  delivering: { label: 'В доставке', tone: 'info' },
  completed: { label: 'Завершён', tone: 'success' },
  cancelled: { label: 'Отменён', tone: 'danger' },
};

export const ORDER_STATUS_FLOW: readonly OrderStatus[] = [
  'created',
  'accepted',
  'cooking',
  'ready',
  'delivering',
  'completed',
];

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useOrderStatus(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useOrdersStore();

  /** Строго заказ по id: current берём только если это он же (не чужой заказ). */
  function findOrder(id: string) {
    return store.orders.find((entry) => entry.id === id) ?? (store.current?.id === id ? store.current : null);
  }

  async function advance(id: string): Promise<void> {
    const order = findOrder(id);
    // Заказ не найден — no-op, current не трогаем (чужой статус/version не уйдёт).
    if (!order) return;
    const currentIndex = ORDER_STATUS_FLOW.indexOf(order.status);
    if (currentIndex < 0 || currentIndex >= ORDER_STATUS_FLOW.length - 1) return;
    const next = ORDER_STATUS_FLOW[currentIndex + 1]!;
    await store.updateStatus(toValue(tenantSlug), id, next, order.version);
  }

  async function cancel(id: string): Promise<void> {
    const order = findOrder(id);
    if (!order) return;
    await store.updateStatus(toValue(tenantSlug), id, 'cancelled', order.version);
  }

  return { meta: ORDER_STATUS_META, advance, cancel };
}
