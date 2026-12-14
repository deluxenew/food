/** Заказы: загрузка списков и деталей. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useOrdersStore } from '../../../stores/domain/orders';
import type { Order, OrderStatus } from '../../../types/domains/orders';

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useOrders(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useOrdersStore();

  async function load(status?: OrderStatus): Promise<Order[]> {
    await store.load(toValue(tenantSlug), status);
    return store.orders;
  }

  async function loadById(id: string, opts?: { guestToken?: string }): Promise<Order | null> {
    return store.loadById(toValue(tenantSlug), id, opts);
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
      store.updateStatus(toValue(tenantSlug), id, status, version),
  };
}
