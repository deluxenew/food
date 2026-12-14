/** Доставка: активные назначения и статусы. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useDeliveryStore } from '../../../stores/domain/delivery';
import type { DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useDelivery(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useDeliveryStore();

  async function load(): Promise<void> {
    await store.load(toValue(tenantSlug));
  }

  async function assign(orderId: string, courierId: string): Promise<DeliveryAssignment | null> {
    return store.assignCourier(toValue(tenantSlug), orderId, courierId);
  }

  async function setStatus(id: string, status: DeliveryAssignmentStatus): Promise<void> {
    await store.updateAssignmentStatus(id, status);
  }

  return {
    store,
    active: computed(() => store.active),
    couriers: computed(() => store.couriers),
    loading: computed(() => store.loading),
    load,
    assign,
    setStatus,
  };
}
