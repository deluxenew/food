/** Курьеры: список и статусы. */

import { useDeliveryStore } from '../../../stores/domain/delivery';
import type { Courier, CourierStatus } from '../../../types/domains/delivery';

export const COURIER_STATUS_META: Record<CourierStatus, { label: string; tone: 'neutral' | 'success' | 'warning' }> = {
  free: { label: 'Свободен', tone: 'success' },
  busy: { label: 'Занят', tone: 'warning' },
  offline: { label: 'Не на смене', tone: 'neutral' },
};

export function useCouriers(tenantSlug: string) {
  const store = useDeliveryStore();

  async function load(): Promise<Courier[]> {
    await store.load(tenantSlug);
    return store.couriers;
  }

  return {
    couriers: computed(() => store.couriers),
    meta: COURIER_STATUS_META,
    load,
  };
}