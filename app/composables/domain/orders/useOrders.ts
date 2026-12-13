/** Заказы: загрузка списков и деталей. */

import { computed } from 'vue';
import { useOrdersStore } from '../../../stores/domain/orders';
import type { Order, OrderStatus } from '../../../types/domains/orders';

export function useOrders(tenantSlug: string) {
  const store = useOrdersStore();

  async function load(status?: OrderStatus): Promise<Order[]> {
    await store.load(tenantSlug, status);
    return store.orders;
  }

  async function loadById(id: string, opts?: { guestToken?: string }): Promise<Order | null> {
    return store.loadById(tenantSlug, id, opts);
  }

  return {
    store,
    orders: computed(() => store.orders),
    current: computed(() => store.current),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    load,
    loadById,
    updateStatus: (id: string, status: OrderStatus, version?: number) =>
      store.updateStatus(tenantSlug, id, status, version),
  };
}