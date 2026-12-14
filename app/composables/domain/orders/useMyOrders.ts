/**
 * «Мои заказы» для роли client в real-режиме.
 *
 * Backend не отдаёт клиентский список заказов (GET /orders — staff-only),
 * поэтому список строится из локального реестра 'sp_my_orders:<tenantSlug>',
 * а статус каждого заказа подтягивается через ordersApi.getById (внутри
 * ретрай с сохранённым гостевым токеном). К staff-списку не обращаемся.
 */

import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { ordersApi } from '../../../services/api/endpoints/orders';
import {
  readMyOrders,
  updateMyOrderStatus,
  type MyOrderRecord,
} from '../../../services/orders/my-orders-registry';

/** @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова. */
export function useMyOrders(tenantSlug: MaybeRefOrGetter<string>) {
  const records = ref<MyOrderRecord[]>([]);
  const loading = ref(false);

  /** Читает реестр тенанта и обновляет статусы заказов (один за другим). */
  async function load(): Promise<MyOrderRecord[]> {
    const slug = toValue(tenantSlug);
    if (!slug) return records.value;
    loading.value = true;
    records.value = readMyOrders(slug);
    for (const record of records.value) {
      try {
        const order = await ordersApi.getById(slug, record.id);
        updateMyOrderStatus(slug, record.id, order.status);
      } catch {
        // Остался последний увиденный статус — это не критично для списка.
      }
    }
    records.value = readMyOrders(slug);
    loading.value = false;
    return records.value;
  }

  return { records, loading, load };
}
