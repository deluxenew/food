/** Доставка: активные назначения и статусы. */

import { useDeliveryStore } from '../../../stores/domain/delivery';
import type { DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';

export function useDelivery(tenantSlug: string) {
  const store = useDeliveryStore();

  async function load(): Promise<void> {
    await store.load(tenantSlug);
  }

  async function assign(orderId: string, courierId: string): Promise<DeliveryAssignment | null> {
    return store.assignCourier(tenantSlug, orderId, courierId);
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