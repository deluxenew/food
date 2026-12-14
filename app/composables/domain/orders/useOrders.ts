/** Заказы: загрузка списков и деталей. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useOrdersStore } from '../../../stores/domain/orders';
import type { ListMeta } from '../../../services/api/types/request';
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

  /** R3-2: одна страница списка (server-driven пагинация) + meta в store. */
  async function loadPage(opts: { page?: number; status?: OrderStatus } = {}): Promise<Order[]> {
    await store.loadPage(toValue(tenantSlug), opts);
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
    page: computed(() => store.page),
    meta: computed(() => store.meta as ListMeta | null),
    load,
    loadPage,
    loadById,
    updateStatus: (id: string, status: OrderStatus, version?: number) =>
      store.updateStatus(toValue(tenantSlug), id, status, version),
  };
}
